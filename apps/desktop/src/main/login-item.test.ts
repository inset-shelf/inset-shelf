import type { LoginItemSettings, Settings } from "electron";
import { describe, expect, it } from "vite-plus/test";

import { createLoginItem } from "./login-item";

const settings = (
  change: Partial<LoginItemSettings> = {}
): LoginItemSettings => ({
  executableWillLaunchAtLogin: false,
  launchItems: [],
  openAtLogin: false,
  status: "not-registered",
  wasOpenedAtLogin: false,
  ...change,
});

const fakeApp = (current: LoginItemSettings) => {
  const written: Settings[] = [];

  return {
    app: {
      getLoginItemSettings: () => current,
      setLoginItemSettings: (change: Settings) => {
        written.push(change);
      },
    },
    written,
  };
};

describe(createLoginItem, () => {
  it("reads Off on Windows when Startup apps turned the registered entry off", () => {
    const { app } = fakeApp(
      settings({ executableWillLaunchAtLogin: false, openAtLogin: true })
    );

    expect(createLoginItem(app, "win32").opensAtLogin()).toBeFalsy();
  });

  it("reads On on Windows when the entry will launch the app", () => {
    const { app } = fakeApp(
      settings({ executableWillLaunchAtLogin: true, openAtLogin: true })
    );

    expect(createLoginItem(app, "win32").opensAtLogin()).toBeTruthy();
  });

  it("reads openAtLogin on macOS", () => {
    const { app } = fakeApp(settings({ openAtLogin: true }));

    expect(createLoginItem(app, "darwin").opensAtLogin()).toBeTruthy();
  });

  it.each(["win32", "darwin"] as const)(
    "registers the login item on %s",
    (platform) => {
      const { app, written } = fakeApp(settings());

      createLoginItem(app, platform).setOpensAtLogin(true);

      expect(written).toStrictEqual([{ openAtLogin: true }]);
    }
  );
});
