import { describe, expect, it } from "vite-plus/test";

import {
  channelOf,
  DEFAULT_SETTINGS,
  effectiveUpdateChannel,
  readSettings,
} from "./settings";

describe(readSettings, () => {
  it("keeps stored values and fills the rest with defaults", () => {
    expect(
      readSettings(JSON.stringify({ markDoneOnCopy: true }))
    ).toStrictEqual({
      ...DEFAULT_SETTINGS,
      markDoneOnCopy: true,
    });
  });

  it("keeps the Quick Capture style picked, and reads an unknown one as Current", () => {
    expect(
      readSettings(JSON.stringify({ captureStyle: "b" })).captureStyle
    ).toBe("b");
    expect(
      readSettings(JSON.stringify({ captureStyle: "z" })).captureStyle
    ).toBe("current");
  });

  it("falls back to the defaults for damaged settings", () => {
    expect(readSettings(JSON.stringify({ iconIn: "taskbar" }))).toStrictEqual(
      DEFAULT_SETTINGS
    );
    expect(readSettings("{ broken")).toStrictEqual(DEFAULT_SETTINGS);
  });

  it("turns recall on for settings saved before it existed, and keeps it off once turned off", () => {
    expect(
      readSettings(JSON.stringify({ markDoneOnCopy: true })).recall
    ).toBeTruthy();
    expect(readSettings(JSON.stringify({ recall: false })).recall).toBeFalsy();
  });

  it("leaves chat lookups and screenshot cards off for a new install", () => {
    expect(readSettings(null)).toMatchObject({
      chatLookups: false,
      screenshotCards: false,
    });
  });

  it("reads settings stored before chat lookups existed as off, keeping the stored values", () => {
    expect(
      readSettings(
        JSON.stringify({
          iconIn: "dock",
          markDoneOnCopy: true,
          screenshotCards: true,
        })
      )
    ).toStrictEqual({
      captureStyle: "current",
      chatLookups: false,
      iconIn: "dock",
      markDoneOnCopy: true,
      recall: true,
      screenshotCards: true,
      shortcuts: {},
      updateChannel: null,
    });
  });

  it("keeps a chosen update channel, and has none until one is chosen", () => {
    expect([
      readSettings(JSON.stringify({ updateChannel: "nightly" })).updateChannel,
      readSettings(JSON.stringify({ updateChannel: "stable" })).updateChannel,
      readSettings(JSON.stringify({ markDoneOnCopy: true })).updateChannel,
    ]).toStrictEqual(["nightly", "stable", null]);
  });

  it("falls back to the defaults for an unknown update channel", () => {
    expect(
      readSettings(
        JSON.stringify({ markDoneOnCopy: true, updateChannel: "beta" })
      )
    ).toStrictEqual(DEFAULT_SETTINGS);
  });

  it("keeps changed shortcuts, and damaged ones never cost the other settings", () => {
    expect(
      readSettings(
        JSON.stringify({
          markDoneOnCopy: true,
          shortcuts: { newNote: "Alt+CommandOrControl+J", toggleShelf: null },
        })
      )
    ).toStrictEqual({
      ...DEFAULT_SETTINGS,
      markDoneOnCopy: true,
      shortcuts: { newNote: "Alt+CommandOrControl+J", toggleShelf: null },
    });
    expect(
      readSettings(
        JSON.stringify({ markDoneOnCopy: true, shortcuts: { newNote: 4 } })
      )
    ).toStrictEqual({ ...DEFAULT_SETTINGS, markDoneOnCopy: true });
  });
});

describe(channelOf, () => {
  it("reads a nightly build from its version, and everything else as stable", () => {
    expect([
      channelOf("0.3.2-nightly.20261130.1"),
      channelOf("0.3.1"),
      channelOf("0.3.1-beta.1"),
    ]).toStrictEqual(["nightly", "stable", "stable"]);
  });
});

describe(effectiveUpdateChannel, () => {
  it("follows the running build until the user chooses, then keeps the choice on any build", () => {
    expect([
      effectiveUpdateChannel(DEFAULT_SETTINGS, "0.3.2-nightly.20261130.1"),
      effectiveUpdateChannel(DEFAULT_SETTINGS, "0.3.1"),
      effectiveUpdateChannel({ updateChannel: "nightly" }, "0.3.2"),
      effectiveUpdateChannel(
        { updateChannel: "stable" },
        "0.3.2-nightly.20261130.1"
      ),
    ]).toStrictEqual(["nightly", "stable", "nightly", "stable"]);
  });
});
