import { describe, expect, it } from "vite-plus/test";

import { resolveShortcuts } from "./keybindings";
import { idePreset, presetChange } from "./setup-presets";

describe(presetChange, () => {
  it.each([
    [true, "Control+Alt+S"],
    [false, "Control+Alt+Shift+X"],
  ] as const)(
    "gives JetBrains users Double Alt and shelf keys IntelliJ leaves free (mac %s)",
    (mac, shelf) => {
      const change = presetChange({}, "jetbrains", mac);

      expect(change.ok && change.keys).toMatchObject({
        captureSelection: "DoubleAlt",
        toggleShelf: shelf,
      });
    }
  );

  it.each(["vscode", "other"] as const)(
    "keeps the defaults for %s, and stores no change for them",
    (ide) => {
      const change = presetChange(
        { captureSelection: "DoubleAlt", toggleShelf: "Control+Alt+Shift+X" },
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
    }).toStrictEqual(idePreset("vscode", true));
  });

  it("refuses, with why, when another shortcut already has the IDE's keys", () => {
    const change = presetChange(
      { writeOnCapture: "Control+Alt+Shift+X" },
      "jetbrains",
      false
    );

    expect(change).toStrictEqual({
      message:
        "Ctrl+Shift+Alt+X is already used by Write a note on the last capture.",
      ok: false,
    });
  });
});
