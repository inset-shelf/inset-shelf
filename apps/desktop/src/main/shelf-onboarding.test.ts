import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { CAPTURE_KEYS_STEP } from "@shared/contracts";
import type { ActionResult, SetupCaptureKeys } from "@shared/contracts";
import { changeShortcut, resolveShortcuts } from "@shared/keybindings";
import type { ShortcutOverrides } from "@shared/keybindings";
import type { Settings } from "electron";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { createLoginItem } from "./login-item";
import type { LoginItemApp } from "./login-item";
import { record, WELCOME } from "./permissions/flow";
import type { OnboardingRecord } from "./permissions/flow";
import { createOnboarding } from "./permissions/onboarding";
import { createOnboardingStore } from "./permissions/store";
import type { OnboardingStore } from "./permissions/store";
import {
  createShelfSetup,
  ranBefore,
  SHELF_HANDOFF,
  SHELF_PERMISSIONS,
  SHELF_STEPS,
  SHELF_TAGLINE,
  shelfOnboardingHandlers,
} from "./shelf-onboarding";
import type { ShelfSetup } from "./shelf-onboarding";
import { nodeStoreFs } from "./shelf-store";

type Platform = "darwin" | "win32";

const PLATFORMS = ["darwin", "win32"] as const;

/**
 * The system's login item as Electron reports it. On Windows that is the
 * Run entry, and Startup apps' own on/off for it.
 */
const fakeSystem = (initial: {
  readonly registered: boolean;
  readonly approved?: boolean;
}) => {
  let { registered } = initial;
  let approved = initial.approved ?? true;
  const written: Settings[] = [];

  const app: LoginItemApp = {
    getLoginItemSettings: () => ({
      executableWillLaunchAtLogin: registered && approved,
      launchItems: [],
      openAtLogin: registered,
      status: registered ? "enabled" : "not-registered",
      wasOpenedAtLogin: false,
    }),
    setLoginItemSettings: (change) => {
      written.push(change);
      registered = change.openAtLogin ?? registered;

      // Electron's `enabled` defaults to true: turning it on clears Startup apps' off.
      if (change.openAtLogin === true) {
        approved = change.enabled ?? true;
      }
    },
  };

  return { app, written };
};

/** Setup as the app wires it: Settings' reading of the login item, and Keyboard Shortcuts' saved keys and checks. */
const setUp = (
  platform: Platform,
  options: {
    readonly system?: ReturnType<typeof fakeSystem>;
    readonly shortcuts?: ShortcutOverrides;
    readonly listening?: boolean;
  } = {}
) => {
  const system = options.system ?? fakeSystem({ registered: false });
  const mac = platform === "darwin";
  let shortcuts = options.shortcuts ?? {};
  let listening = options.listening ?? true;
  let onPage = true;
  let changes = 0;

  const setup = createShelfSetup({
    captureKeys: () => resolveShortcuts(shortcuts, mac).captureSelection,
    listening: () => listening,
    loginItem: createLoginItem(system.app, platform),
    onCaptureKeysPage: () => onPage,
    onChange: () => {
      changes += 1;
    },
    saveCaptureKeys: async (keys: SetupCaptureKeys): Promise<ActionResult> => {
      const change = changeShortcut(shortcuts, "captureSelection", keys, mac);

      if (!change.ok) {
        return { message: change.message, ok: false };
      }

      ({ overrides: shortcuts } = change);

      return await Promise.resolve({ ok: true });
    },
  });

  const settings = createLoginItem(system.app, platform);

  return {
    changes: () => changes,
    /** The setup window is in front on the capture keys page (true), or not. */
    onPage: (on: boolean) => {
      onPage = on;
    },
    settingsShows: () => settings.opensAtLogin(),
    setListening: (on: boolean) => {
      listening = on;
    },
    setup,
    shortcuts: () => shortcuts,
    written: system.written,
  };
};

const memoryStore = (initial: OnboardingRecord | null = null) => {
  let saved = initial;

  return {
    read: async () => await Promise.resolve(saved),
    saved: () => saved,
    write: async (next: OnboardingRecord) => {
      saved = next;
      await Promise.resolve();
    },
  };
};

/** The flow on this platform as the app sets it up, with nothing left to allow. */
const flow = (
  platform: Platform,
  store: OnboardingStore,
  installedBefore = false
) =>
  createOnboarding({
    appName: "Inset Shelf",
    checks: {
      granted: () => true,
      openPane: () => {},
      prompt: () => {},
    },
    handOff: SHELF_HANDOFF,
    mac: platform === "darwin",
    onClosed: () => {},
    onEnded: () => {},
    onView: () => {},
    osMajor: 26,
    appSteps: SHELF_STEPS,
    outsideMac: true,
    permissions: SHELF_PERMISSIONS,
    pollFast: () => {},
    quit: () => {},
    ranBefore: async () => await Promise.resolve(installedBefore),
    relaunch: () => {},
    setTimer: () => () => {},
    store,
    tagline: SHELF_TAGLINE,
    tile: () => null,
    window: { hide: () => {}, present: () => {} },
  });

/** The setup window's handlers as the app serves them, over the flow and setup's choices. */
const served = (
  platform: Platform,
  setup: ShelfSetup,
  store: OnboardingStore
) => {
  const onboarding = flow(platform, store);

  const handlers = shelfOnboardingHandlers({
    fitHeight: () => {},
    onboarding,
    setup,
    startDrag: () => {},
  });

  return { handlers, onboarding };
};

describe(createShelfSetup, () => {
  it.each(PLATFORMS)(
    "turns Open at Login on and off on %s, as Settings then shows it",
    (platform) => {
      const { changes, settingsShows, setup } = setUp(platform);

      expect(setup.view().openAtLogin).toBeFalsy();

      setup.setOpenAtLogin(true);

      expect([setup.view().openAtLogin, settingsShows()]).toStrictEqual([
        true,
        true,
      ]);

      setup.setOpenAtLogin(false);

      expect([
        setup.view().openAtLogin,
        settingsShows(),
        changes(),
      ]).toStrictEqual([false, false, 2]);
    }
  );

  it("shows Off on Windows for an entry Startup apps turned off, and On once turned on again", () => {
    const { settingsShows, setup } = setUp("win32", {
      system: fakeSystem({ approved: false, registered: true }),
    });

    expect(setup.view().openAtLogin).toBeFalsy();

    setup.setOpenAtLogin(true);

    expect([setup.view().openAtLogin, settingsShows()]).toStrictEqual([
      true,
      true,
    ]);
  });

  it.each(PLATFORMS)(
    "keeps earlier choices on %s when setup is skipped, resumed, finished or opened again",
    async (platform) => {
      const earlier = { captureSelection: "DoubleAlt" };

      const { setup, shortcuts, written } = setUp(platform, {
        shortcuts: earlier,
        system: fakeSystem({ registered: true }),
      });

      const store = memoryStore();

      // A first run, skipped on the capture keys page.
      const skipped = served(platform, setup, store);

      await expect(skipped.onboarding.launch()).resolves.toBeTruthy();
      expect(skipped.handlers.getSetup()).toMatchObject({
        captureKeys: "DoubleAlt",
        openAtLogin: true,
      });
      skipped.handlers.next();
      expect(skipped.onboarding.view().step).toStrictEqual({
        id: CAPTURE_KEYS_STEP,
        kind: "app",
      });
      skipped.handlers.skip();

      // A quit partway, then the next launch goes on where it was, through Done.
      await store.write(record("active", WELCOME));
      const resumed = served(platform, setup, store);

      await expect(resumed.onboarding.launch()).resolves.toBeTruthy();
      resumed.handlers.next();
      resumed.handlers.next();
      expect(resumed.onboarding.view().step).toStrictEqual({ kind: "done" });
      resumed.handlers.finish("start");

      // Set Up Permissions… on macOS opens it again; elsewhere it stays closed.
      resumed.onboarding.open();
      resumed.handlers.next();
      resumed.handlers.next();
      resumed.handlers.finish("showAround");

      expect({
        saved: store.saved()?.status,
        setup: resumed.handlers.getSetup(),
        shortcuts: shortcuts(),
        written,
      }).toStrictEqual({
        saved: "finished",
        setup: {
          captureKeys: "DoubleAlt",
          captureReady: true,
          openAtLogin: true,
          practiced: 0,
        },
        shortcuts: earlier,
        written: [],
      });
    }
  );

  it.each(PLATFORMS)(
    "shows a choice made in Settings, as the system has it, on %s",
    (platform) => {
      const system = fakeSystem({ registered: false });
      const { setup } = setUp(platform, { system });

      // Settings' switch, through its own reading of the login item.
      createLoginItem(system.app, platform).setOpensAtLogin(true);

      expect(setup.view().openAtLogin).toBeTruthy();
    }
  );

  it.each(PLATFORMS)(
    "keeps Double Shift until other keys are chosen, and saves them as Keyboard Shortcuts does on %s",
    async (platform) => {
      const { setup, shortcuts } = setUp(platform);

      expect(setup.view().captureKeys).toBe("DoubleShift");

      await expect(
        setup.chooseCaptureKeys("DoubleControl")
      ).resolves.toStrictEqual({
        ok: true,
      });
      expect([setup.view().captureKeys, shortcuts()]).toStrictEqual([
        "DoubleControl",
        { captureSelection: "DoubleControl" },
      ]);

      await setup.chooseCaptureKeys("DoubleAlt");
      await setup.chooseCaptureKeys("DoubleShift");

      // The default is kept as no change at all.
      expect([setup.view().captureKeys, shortcuts()]).toStrictEqual([
        "DoubleShift",
        {},
      ]);
    }
  );

  it.each([
    ["darwin", "⌃ ⌃ is already used by Show or hide the shelf."],
    ["win32", "Ctrl Ctrl is already used by Show or hide the shelf."],
  ] as const)(
    "refuses keys another shortcut has on %s, and keeps the ones before",
    async (platform, message) => {
      const earlier = { toggleShelf: "DoubleControl" };
      const { setup, shortcuts } = setUp(platform, { shortcuts: earlier });

      await expect(
        setup.chooseCaptureKeys("DoubleControl")
      ).resolves.toStrictEqual({
        message,
        ok: false,
      });
      expect([setup.view().captureKeys, shortcuts()]).toStrictEqual([
        "DoubleShift",
        earlier,
      ]);
    }
  );

  it("catches the capture keys while the practice field has focus on the page, and nothing else", () => {
    const { onPage, setup } = setUp("win32");

    // Before practice, as in setup opened again after a quit: capture as usual.
    expect(setup.catchCapture()).toBeFalsy();

    setup.practice(true);

    expect([setup.catchCapture(), setup.catchCapture()]).toStrictEqual([
      true,
      true,
    ]);
    expect(setup.view().practiced).toBe(2);

    // Another window in front, or setup closed or on another page: capture works again at once.
    onPage(false);

    expect(setup.catchCapture()).toBeFalsy();

    onPage(true);
    setup.practice(false);

    expect([setup.catchCapture(), setup.view().practiced]).toStrictEqual([
      false,
      2,
    ]);
  });

  it("starts practice over when other keys are chosen, and not when they are refused", async () => {
    const { setup } = setUp("darwin", {
      shortcuts: { toggleShelf: "DoubleAlt" },
    });

    setup.practice(true);
    setup.catchCapture();
    await setup.chooseCaptureKeys("DoubleAlt");

    expect(setup.view().practiced).toBe(1);

    await setup.chooseCaptureKeys("DoubleControl");

    expect(setup.view().practiced).toBe(0);
  });

  it("says a double tap can't fire on macOS until Accessibility is allowed, and other keys can", () => {
    const { setListening, setup } = setUp("darwin", { listening: false });

    expect(setup.view().captureReady).toBeFalsy();

    setListening(true);

    expect(setup.view().captureReady).toBeTruthy();

    const other = setUp("darwin", {
      listening: false,
      shortcuts: { captureSelection: "Control+Alt+Space" },
    });

    expect(other.setup.view()).toMatchObject({
      captureKeys: "Control+Alt+Space",
      captureReady: true,
    });
  });
});

describe(ranBefore, () => {
  const folders: string[] = [];

  /** A data folder holding these files, and these folders when a name ends in /. */
  const dataFolder = (names: readonly string[]): string => {
    const dir = mkdtempSync(path.join(tmpdir(), "inset-setup-"));

    folders.push(dir);

    for (const name of names) {
      if (name.endsWith("/")) {
        mkdirSync(path.join(dir, name));
      } else {
        writeFileSync(path.join(dir, name), "");
      }
    }

    return dir;
  };

  afterEach(() => {
    for (const dir of folders.splice(0)) {
      rmSync(dir, { force: true, recursive: true });
    }
  });

  it.each([
    [[], false],
    // Electron's own files appear on any launch, a first one included.
    [["Local State", "Preferences", "Cache/"], false],
    // A build from before setup made attachments at launch and wrote the rest only on a change.
    [["attachments/"], true],
    [["shelf.json.prev"], true],
    [["updater.log"], true],
    [["shelf.json"], true],
    [["settings.json"], true],
  ] as const)("finds an earlier install in %j: %s", async (names, found) => {
    await expect(ranBefore(dataFolder(names))).resolves.toBe(found);
  });

  it("doesn't show setup on Windows to a profile from before setup existed", async () => {
    const dir = dataFolder(["attachments/"]);
    const file = path.join(dir, "onboarding.json");

    const onboarding = flow(
      "win32",
      createOnboardingStore(file, nodeStoreFs),
      await ranBefore(dir)
    );

    await expect(onboarding.launch()).resolves.toBeFalsy();
    expect(JSON.parse(readFileSync(file, "utf-8"))).toStrictEqual(
      record("finished", { kind: "done" })
    );
  });
});
