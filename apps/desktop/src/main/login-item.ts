import type { LoginItemSettings, Settings } from "electron";

/** The part of Electron's `app` that reads and writes the login item. */
export interface LoginItemApp {
  readonly getLoginItemSettings: () => LoginItemSettings;
  readonly setLoginItemSettings: (settings: Settings) => void;
}

export interface LoginItem {
  /** Whether the app opens when the user logs in. */
  readonly opensAtLogin: () => boolean;
  readonly setOpensAtLogin: (on: boolean) => void;
}

/**
 * Open at Login on macOS and Windows.
 *
 * On Windows, `openAtLogin` says only that the Run registry entry names this
 * executable. Task Manager and Settings › Startup apps turn an entry off in a
 * separate StartupApproved value, so the switch could read On while Windows
 * skipped the app at every login, and turning it on again changed nothing.
 * There, `executableWillLaunchAtLogin` is what happens at the next login.
 * Turning the switch on then clears StartupApproved's off, as Electron's
 * `enabled` defaults to true.
 */
export const createLoginItem = (
  app: LoginItemApp,
  platform: NodeJS.Platform
): LoginItem => {
  const isWindows = platform === "win32";

  return {
    opensAtLogin: () => {
      const settings = app.getLoginItemSettings();

      return isWindows
        ? settings.executableWillLaunchAtLogin
        : settings.openAtLogin;
    },
    setOpensAtLogin: (on) => {
      app.setLoginItemSettings({ openAtLogin: on });
    },
  };
};

/** Remembers, beside the app's data, that the one-time repair below has run. */
export interface RepairMark {
  readonly done: () => Promise<boolean>;
  readonly markDone: () => Promise<void>;
}

/**
 * Once per install, turns back on a Windows login item that this executable
 * registered but Startup apps turned off. Before the switch read
 * `executableWillLaunchAtLogin`, it showed On for such an item, so a user who
 * chose Open at Login had no way to see that Windows skipped the app.
 *
 * It runs only once: a user who turns the app off in Startup apps after it is
 * left alone. The mark is written first, so a failed write skips the repair
 * rather than repeating it at every start. True when it turned the item on.
 */
export const repairLoginItemOnce = async (
  app: LoginItemApp,
  platform: NodeJS.Platform,
  mark: RepairMark
): Promise<boolean> => {
  if (platform !== "win32" || (await mark.done())) {
    return false;
  }

  try {
    await mark.markDone();
  } catch {
    return false;
  }

  const settings = app.getLoginItemSettings();

  if (!settings.openAtLogin || settings.executableWillLaunchAtLogin) {
    return false;
  }

  // Electron's `enabled` defaults to true: this clears StartupApproved's off.
  app.setLoginItemSettings({ openAtLogin: true });

  return true;
};
