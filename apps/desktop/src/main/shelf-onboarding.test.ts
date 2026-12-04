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

      const onboarding = firstRun(platform);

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
