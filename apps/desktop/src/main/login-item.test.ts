import type { LoginItemSettings, Settings } from "electron";
import { describe, expect, it } from "vite-plus/test";

import { createLoginItem, repairLoginItemOnce } from "./login-item";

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

const fakeMark = (options: { done?: boolean; failWrite?: boolean } = {}) => {
  const state = { done: options.done ?? false, writes: 0 };

  return {
    mark: {
      done: async () => {
        await Promise.resolve();

        return state.done;
      },
      markDone: async () => {
        await Promise.resolve();
        state.writes += 1;

        if (options.failWrite === true) {
          throw new Error("EACCES");
        }

        state.done = true;
      },
    },
    state,
  };
};

const turnedOff = settings({
  executableWillLaunchAtLogin: false,
  openAtLogin: true,
});

describe(repairLoginItemOnce, () => {
  it("turns a registered item Startup apps turned off back on, once", async () => {
    const { app, written } = fakeApp(turnedOff);
    const { mark, state } = fakeMark();

    await expect(repairLoginItemOnce(app, "win32", mark)).resolves.toBeTruthy();
    await expect(repairLoginItemOnce(app, "win32", mark)).resolves.toBeFalsy();

    expect(written).toStrictEqual([{ openAtLogin: true }]);
    expect(state.writes).toBe(1);
  });

  it("leaves an item alone once the repair has run", async () => {
    const { app, written } = fakeApp(turnedOff);

    await expect(
      repairLoginItemOnce(app, "win32", fakeMark({ done: true }).mark)
    ).resolves.toBeFalsy();
    expect(written).toStrictEqual([]);
  });

  it("skips the repair when the mark can't be written", async () => {
    const { app, written } = fakeApp(turnedOff);

    await expect(
      repairLoginItemOnce(app, "win32", fakeMark({ failWrite: true }).mark)
    ).resolves.toBeFalsy();
    expect(written).toStrictEqual([]);
  });

  it.each([
    ["no item", settings()],
    [
      "an enabled item",
      settings({ executableWillLaunchAtLogin: true, openAtLogin: true }),
    ],
  ])("changes nothing for %s, and marks it done", async (_name, current) => {
    const { app, written } = fakeApp(current);
    const { mark, state } = fakeMark();

    await expect(repairLoginItemOnce(app, "win32", mark)).resolves.toBeFalsy();
    expect(written).toStrictEqual([]);
    expect(state.done).toBeTruthy();
  });

  it("does nothing on macOS", async () => {
    const { app, written } = fakeApp(turnedOff);
    const { mark, state } = fakeMark();

    await expect(repairLoginItemOnce(app, "darwin", mark)).resolves.toBeFalsy();
    expect(written).toStrictEqual([]);
    expect(state.writes).toBe(0);
  });
});
