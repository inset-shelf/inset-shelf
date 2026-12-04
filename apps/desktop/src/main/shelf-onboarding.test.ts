import { CAPTURE_KEYS_STEP } from "@shared/contracts";
import type { ActionResult, SetupCaptureKeys } from "@shared/contracts";
import { changeShortcut, resolveShortcuts } from "@shared/keybindings";
import type { ShortcutOverrides } from "@shared/keybindings";
import type { Settings } from "electron";
import { describe, expect, it } from "vite-plus/test";

import { createLoginItem } from "./login-item";
import type { LoginItemApp } from "./login-item";
import type { OnboardingRecord } from "./permissions/flow";
import { createOnboarding } from "./permissions/onboarding";
import {
  createShelfSetup,
  SHELF_HANDOFF,
  SHELF_PERMISSIONS,
  SHELF_STEPS,
  SHELF_TAGLINE,
} from "./shelf-onboarding";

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

/** The first-run flow on this platform, with nothing to allow and setup's choices on Done. */
const firstRun = (platform: Platform) => {
  let saved: OnboardingRecord | null = null;

  return createOnboarding({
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
    ranBefore: async () => await Promise.resolve(false),
    relaunch: () => {},
    setTimer: () => () => {},
    store: {
      read: async () => await Promise.resolve(saved),
      write: async (next) => {
        saved = next;
        await Promise.resolve();
      },
    },
    tagline: SHELF_TAGLINE,
    tile: () => null,
    window: { hide: () => {}, present: () => {} },
  });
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
    "keeps earlier choices on %s when setup is skipped, finished or opened again",
    async (platform) => {
      const earlier = { captureSelection: "DoubleAlt" };

      const { settingsShows, setup, shortcuts, written } = setUp(platform, {
        shortcuts: earlier,
        system: fakeSystem({ registered: true }),
      });

      const onboarding = firstRun(platform);

      await expect(onboarding.launch()).resolves.toBeTruthy();
      expect(setup.view()).toMatchObject({
        captureKeys: "DoubleAlt",
        openAtLogin: true,
      });

      onboarding.next();
      expect(onboarding.view().step).toStrictEqual({
        id: CAPTURE_KEYS_STEP,
        kind: "app",
      });
      onboarding.skip();
      // Set Up Permissions… on macOS comes back to the flow; elsewhere it stays closed.
      onboarding.open();
      onboarding.next();
      onboarding.next();
      onboarding.finish("start");
      onboarding.close();

      expect({
        setup: setup.view(),
        shortcuts: shortcuts(),
        shows: settingsShows(),
        written,
      }).toStrictEqual({
        setup: {
          captureKeys: "DoubleAlt",
          captureReady: true,
          openAtLogin: true,
          practiced: 0,
        },
        shortcuts: earlier,
        shows: true,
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
