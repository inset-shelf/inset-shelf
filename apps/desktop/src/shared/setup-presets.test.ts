import { describe, expect, it } from "vite-plus/test";

import { resolveShortcuts } from "./keybindings";
import { IDE_PRESETS, presetChange } from "./setup-presets";

describe(presetChange, () => {
  it.each([true, false])(
    "gives JetBrains users Double Alt and Ctrl+Alt+K, which IntelliJ leaves free (mac %s)",
    (mac) => {
      const change = presetChange({}, "jetbrains", mac);

      expect(change.ok && change.keys).toMatchObject({
        captureSelection: "DoubleAlt",
        toggleShelf: "Control+Alt+K",
      });
    }
  );

  it.each(["vscode", "other"] as const)(
    "keeps the defaults for %s, and stores no change for them",
    (ide) => {
      const change = presetChange(
        { captureSelection: "DoubleAlt", toggleShelf: "Control+Alt+K" },
        ide,
        false
      );

      expect(change.ok && change.overrides).toStrictEqual({});
    }
  );

  it("matches the defaults for VS Code, so a new install needs no change", () => {
    const keys = resolveShortcuts({}, true);

    expect({
      captureSelection: keys.captureSelection,
      toggleShelf: keys.toggleShelf,
    }).toStrictEqual(IDE_PRESETS.vscode);
  });

  it("refuses, with why, when another shortcut already has the IDE's keys", () => {
    const change = presetChange(
      { writeOnCapture: "Control+Alt+K" },
      "jetbrains",
      false
    );

    expect(change).toStrictEqual({
      message:
        "Ctrl+Alt+K is already used by Write a note on the last capture.",
      ok: false,
    });
  });
});
