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
