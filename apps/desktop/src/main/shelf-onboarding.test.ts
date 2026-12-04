import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import type { Settings } from "electron";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { createLoginItem } from "./login-item";
import type { LoginItemApp } from "./login-item";
import { record } from "./permissions/flow";
import type { OnboardingRecord } from "./permissions/flow";
import { createOnboarding } from "./permissions/onboarding";
import { createOnboardingStore } from "./permissions/store";
import type { OnboardingStore } from "./permissions/store";
import {
  createShelfSetup,
  ranBefore,
  SHELF_HANDOFF,
  SHELF_PERMISSIONS,
  SHELF_TAGLINE,
} from "./shelf-onboarding";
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

/** Setup as the app wires it, beside the Settings window's own reading of the login item. */
const setUp = (
  platform: Platform,
  system = fakeSystem({ registered: false })
) => {
  let changes = 0;

  const setup = createShelfSetup({
    loginItem: createLoginItem(system.app, platform),
    onChange: () => {
      changes += 1;
    },
  });

  const settings = createLoginItem(system.app, platform);

  return {
    changes: () => changes,
    settingsShows: () => settings.opensAtLogin(),
    setup,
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

describe(createShelfSetup, () => {
  it.each(PLATFORMS)(
    "turns Open at Login on and off on %s, as Settings then shows it",
    (platform) => {
      const { changes, settingsShows, setup } = setUp(platform);

      expect(setup.view()).toStrictEqual({ openAtLogin: false });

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
    const { settingsShows, setup } = setUp(
      "win32",
      fakeSystem({ approved: false, registered: true })
    );

    expect(setup.view()).toStrictEqual({ openAtLogin: false });

    setup.setOpenAtLogin(true);

    expect([setup.view().openAtLogin, settingsShows()]).toStrictEqual([
      true,
      true,
    ]);
  });

  it.each(PLATFORMS)(
    "keeps an earlier choice on %s when setup is skipped, finished or opened again",
    async (platform) => {
      const { settingsShows, setup, written } = setUp(
        platform,
        fakeSystem({ registered: true })
      );

      const onboarding = flow(platform, memoryStore());

      await expect(onboarding.launch()).resolves.toBeTruthy();
      expect(setup.view()).toStrictEqual({ openAtLogin: true });

      onboarding.skip();
      // Set Up Permissions… on macOS comes back to the flow; elsewhere it stays closed.
      onboarding.open();
      onboarding.next();
      onboarding.next();
      onboarding.finish("start");
      onboarding.close();

      expect({
        setup: setup.view(),
        shows: settingsShows(),
        written,
      }).toStrictEqual({
        setup: { openAtLogin: true },
        shows: true,
        written: [],
      });
    }
  );

  it.each(PLATFORMS)(
    "shows a choice made in Settings, as the system has it, on %s",
    (platform) => {
      const system = fakeSystem({ registered: false });
      const { setup } = setUp(platform, system);

      // Settings' switch, through its own reading of the login item.
      createLoginItem(system.app, platform).setOpensAtLogin(true);

      expect(setup.view()).toStrictEqual({ openAtLogin: true });
    }
  );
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
