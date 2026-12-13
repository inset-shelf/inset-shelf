import { describe, expect, it } from "vite-plus/test";

import { INITIAL_TAP_STATES, stepTaps } from "./double-tap";
import type { CodeKeyEvent, TapModifier } from "./double-tap";
import {
  bindingText,
  changeShortcut,
  normalizeBinding,
  recordPress,
  resetShortcut,
  resolveShortcuts,
  SHORTCUT_IDS,
  SHORTCUTS,
} from "./keybindings";
import type { RecordedPress } from "./keybindings";

const press = (
  key: string,
  code: string,
  modifiers: Partial<RecordedPress> = {}
): RecordedPress => ({
  altKey: false,
  code,
  ctrlKey: false,
  key,
  metaKey: false,
  shiftKey: false,
  ...modifiers,
});

describe(resolveShortcuts, () => {
  it("starts from the defaults", () => {
    const keys = resolveShortcuts({}, true);

    expect(keys.toggleShelf).toBe("Control+Alt+S");
    expect(keys.captureSelection).toBe("DoubleShift");
    expect(keys.newNote).toBe("CommandOrControl+N");
    expect(Object.keys(keys).toSorted()).toStrictEqual(
      [...SHORTCUT_IDS].toSorted()
    );
  });

  it("leaves Attach Files unassigned when a saved shortcut already uses its default keys", () => {
    const keys = resolveShortcuts({ find: "Shift+CommandOrControl+U" }, true);

    expect(keys.find).toBe("Shift+CommandOrControl+U");
    expect(keys.attachFiles).toBeNull();
    expect(resolveShortcuts({}, true).attachFiles).toBe(
      "Shift+CommandOrControl+U"
    );
  });

  it("leaves the command palette unassigned when a saved shortcut already uses ⌘K", () => {
    for (const mac of [true, false]) {
      const keys = resolveShortcuts({ find: "CommandOrControl+K" }, mac);

      expect(keys.find).toBe("CommandOrControl+K");
      expect(keys.commandPalette).toBeNull();
      expect(resolveShortcuts({}, mac).commandPalette).toBe(
        "CommandOrControl+K"
      );
    }
  });

  it("keeps the command palette's keys once the user chose them", () => {
    const keys = resolveShortcuts(
      {
        commandPalette: "Shift+CommandOrControl+K",
        find: "CommandOrControl+K",
      },
      true
    );

    expect(keys.commandPalette).toBe("Shift+CommandOrControl+K");
    expect(keys.find).toBe("CommandOrControl+K");
  });

  it("takes the user's keys and removed ones, but not damaged or unknown ones", () => {
    const keys = resolveShortcuts(
      {
        captureSelection: "DoubleControl",
        find: "Hyper+F",
        newNote: "CommandOrControl+Alt+J",
        nonsense: "CommandOrControl+K",
        toggleShelf: null,
      },
      true
    );

    expect(keys.newNote).toBe("Alt+CommandOrControl+J");
    expect(keys.toggleShelf).toBeNull();
    expect(keys.captureSelection).toBe("DoubleControl");
    expect(keys.find).toBe(SHORTCUTS.find.default);
    expect(keys).not.toHaveProperty("nonsense");
  });

  it("never takes a double tap of the Windows key, or one for an app shortcut", () => {
    expect(
      resolveShortcuts({ captureSelection: "DoubleCommand" }, false)
        .captureSelection
    ).toBe("DoubleShift");
    expect(
      resolveShortcuts({ captureSelection: "DoubleCommand" }, true)
        .captureSelection
    ).toBe("DoubleCommand");
    expect(resolveShortcuts({ newNote: "DoubleAlt" }, true).newNote).toBe(
      "CommandOrControl+N"
    );
  });
});

describe(changeShortcut, () => {
  it("stores new keys, and keys equal to the default as no change", () => {
    const changed = changeShortcut({}, "newNote", "CommandOrControl+J", true);

    expect(changed).toMatchObject({
      ok: true,
      overrides: { newNote: "CommandOrControl+J" },
    });

    const back = changeShortcut(
      { newNote: "CommandOrControl+J" },
      "newNote",
      "CommandOrControl+N",
      true
    );

    expect(back).toMatchObject({ ok: true, overrides: {} });
  });

  it("removes a shortcut", () => {
    expect(changeShortcut({}, "toggleShelf", null, true)).toMatchObject({
      keys: { toggleShelf: null },
      ok: true,
      overrides: { toggleShelf: null },
    });
  });

  it("refuses keys another shortcut uses, naming it", () => {
    expect(
      changeShortcut({}, "newNote", "Shift+CommandOrControl+N", true)
    ).toStrictEqual({
      message: "⇧⌘N is already used by New section.",
      ok: false,
    });
    expect(
      changeShortcut({}, "toggleShelf", "Shift+Control+N", false)
    ).toStrictEqual({
      message: "Ctrl+Shift+N is already used by New section.",
      ok: false,
    });
    expect(
      changeShortcut({}, "toggleShelf", "DoubleShift", true)
    ).toMatchObject({ ok: false });
  });

  it("takes the Quick Capture defaults without a conflict, and leaves ⌘S free", () => {
    for (const mac of [true, false]) {
      for (const id of ["attachFiles", "takeScreenshot"] as const) {
        expect(
          changeShortcut({}, id, SHORTCUTS[id].default, mac)
        ).toMatchObject({ ok: true });
      }

      expect(
        changeShortcut({}, "newNote", "CommandOrControl+S", mac)
      ).toMatchObject({ ok: true });
    }
  });

  it("refuses the keys the shelf keeps for itself", () => {
    expect(
      changeShortcut({}, "newNote", "CommandOrControl+C", false)
    ).toStrictEqual({ message: "Ctrl+C is already used by Copy.", ok: false });
    expect(
      changeShortcut({}, "find", "CommandOrControl+W", true)
    ).toMatchObject({ ok: false });
    // ⌘1–9 no longer pick a section, so they are free to give.
    expect(
      changeShortcut({}, "find", "CommandOrControl+3", true)
    ).toMatchObject({ ok: true });
    expect(
      changeShortcut({}, "toggleShelf", "Shift+Command+4", true)
    ).toStrictEqual({
      message: "⇧⌘4 is already used by macOS screenshots.",
      ok: false,
    });
  });

  it("asks for ⌘ in the app's shortcuts, and a real modifier in global ones", () => {
    expect(changeShortcut({}, "newNote", "Alt+J", true)).toMatchObject({
      message: "Use ⌘ in this shortcut, with ⇧ or ⌥ if you like.",
      ok: false,
    });
    expect(changeShortcut({}, "newNote", "Control+J", true)).toMatchObject({
      ok: false,
    });
  });

  it("asks for a real modifier in global ones, and no double tap for the app's", () => {
    expect(changeShortcut({}, "toggleShelf", "Shift+J", false)).toMatchObject({
      message: "Use Ctrl or Alt in this shortcut, or tap a modifier twice.",
      ok: false,
    });
    expect(changeShortcut({}, "toggleShelf", "Command+J", false)).toMatchObject(
      { ok: false }
    );
    expect(changeShortcut({}, "newNote", "DoubleAlt", true)).toMatchObject({
      ok: false,
    });
    expect(
      changeShortcut({}, "captureSelection", "DoubleCommand", false)
    ).toMatchObject({ ok: false });
  });

  it("takes global keys and double taps", () => {
    expect(
      changeShortcut({}, "toggleShelf", "Alt+Command+K", true)
    ).toMatchObject({ ok: true, overrides: { toggleShelf: "Alt+Command+K" } });
    expect(
      changeShortcut({}, "captureSelection", "DoubleAlt", false)
    ).toMatchObject({ ok: true, overrides: { captureSelection: "DoubleAlt" } });
  });

  it("lets a shortcut take keys another one gave up", () => {
    const freed = changeShortcut({}, "find", "CommandOrControl+G", true);

    expect(
      changeShortcut(
        freed.ok ? freed.overrides : {},
        "newNote",
        "CommandOrControl+F",
        true
      )
    ).toMatchObject({ ok: true });
  });
});

describe(resetShortcut, () => {
  it("puts every shortcut back", () => {
    expect(
      resetShortcut(
        { newNote: "CommandOrControl+J", toggleShelf: null },
        null,
        true
      )
    ).toMatchObject({
      keys: resolveShortcuts({}, true),
      ok: true,
      overrides: {},
    });
  });

  it("puts one back, unless another shortcut took its keys meanwhile", () => {
    expect(
      resetShortcut(
        { newNote: "CommandOrControl+J", toggleShelf: null },
        "toggleShelf",
        true
      )
    ).toMatchObject({ ok: true, overrides: { newNote: "CommandOrControl+J" } });
    expect(
      resetShortcut(
        { description: "CommandOrControl+E", newNote: "CommandOrControl+D" },
        "description",
        true
      )
    ).toStrictEqual({
      message: "⌘D is now used by New note. Change that one first.",
      ok: false,
    });
  });
});

describe(recordPress, () => {
  it("writes ⌘ as CommandOrControl for the app's keys", () => {
    expect(
      recordPress(
        press("j", "KeyJ", { metaKey: true, shiftKey: true }),
        "app",
        true
      )
    ).toStrictEqual({ binding: "Shift+CommandOrControl+J", kind: "keys" });
    expect(
      recordPress(press("j", "KeyJ", { ctrlKey: true }), "app", false)
    ).toStrictEqual({ binding: "CommandOrControl+J", kind: "keys" });
  });

  it("writes the real modifiers for global keys", () => {
    expect(
      recordPress(
        press("k", "KeyK", { altKey: true, ctrlKey: true }),
        "global",
        true
      )
    ).toStrictEqual({ binding: "Control+Alt+K", kind: "keys" });
    expect(
      recordPress(
        press("k", "KeyK", { altKey: true, metaKey: true }),
        "global",
        true
      )
    ).toStrictEqual({ binding: "Alt+Command+K", kind: "keys" });
    expect(
      recordPress(
        press("k", "KeyK", { altKey: true, ctrlKey: true }),
        "global",
        false
      )
    ).toStrictEqual({ binding: "Control+Alt+K", kind: "keys" });
  });

  it("reads the key's place where ⌥ or ⇧ changed what it types", () => {
    expect(
      recordPress(
        press("ç", "KeyC", { altKey: true, metaKey: true }),
        "app",
        true
      )
    ).toStrictEqual({ binding: "Alt+CommandOrControl+C", kind: "keys" });
    expect(
      recordPress(
        press("?", "Slash", { metaKey: true, shiftKey: true }),
        "app",
        true
      )
    ).toStrictEqual({ binding: "Shift+CommandOrControl+/", kind: "keys" });
    expect(
      recordPress(
        press("ArrowUp", "ArrowUp", { altKey: true, metaKey: true }),
        "app",
        true
      )
    ).toStrictEqual({ binding: "Alt+CommandOrControl+Up", kind: "keys" });
  });

  it("waits through modifiers, stops on Escape and removes on ⌫", () => {
    expect(
      recordPress(press("Shift", "ShiftLeft", { shiftKey: true }), "app", true)
    ).toStrictEqual({
      kind: "waiting",
    });
    expect(recordPress(press("Escape", "Escape"), "app", true)).toStrictEqual({
      kind: "cancel",
    });
    expect(
      recordPress(press("Backspace", "Backspace"), "global", false)
    ).toStrictEqual({
      kind: "remove",
    });
  });
});

describe(bindingText, () => {
  it("writes double taps and keys as the system does", () => {
    expect(bindingText("DoubleShift", true)).toBe("⇧ ⇧");
    expect(bindingText("DoubleControl", false)).toBe("Ctrl Ctrl");
    expect(bindingText("Alt+Command+K", true)).toBe("⌥⌘K");
    expect(bindingText("Control+Alt+K", false)).toBe("Ctrl+Alt+K");
  });
});

describe(normalizeBinding, () => {
  it("writes the modifiers in one order", () => {
    expect(normalizeBinding("CommandOrControl+Shift+Alt+K")).toBe(
      "Alt+Shift+CommandOrControl+K"
    );
    expect(normalizeBinding("Shift+Shift+K")).toBeNull();
    expect(normalizeBinding("Super+K")).toBeNull();
  });
});

const tap = (code: string, at: number): CodeKeyEvent[] => [
  { at, code, type: "down" },
  { at: at + 50, code, type: "up" },
];

const fired = (events: readonly CodeKeyEvent[]): (TapModifier | null)[] => {
  let states = INITIAL_TAP_STATES;

  return events.flatMap((event) => {
    const step = stepTaps(states, event);

    ({ states } = step);

    return step.fired === null ? [] : [step.fired];
  });
};

describe(stepTaps, () => {
  it("tells which modifier was tapped twice", () => {
    expect(
      fired([...tap("ControlLeft", 0), ...tap("ControlRight", 200)])
    ).toStrictEqual(["Control"]);
    expect(fired([...tap("AltLeft", 0), ...tap("AltLeft", 200)])).toStrictEqual(
      ["Alt"]
    );
    expect(
      fired([...tap("ShiftLeft", 0), ...tap("AltLeft", 200)])
    ).toStrictEqual([]);
  });
});

describe("Shift with punctuation on Windows", () => {
  it("refuses it, since the shifted character can't be matched", () => {
    expect(
      changeShortcut({}, "newNote", "Shift+CommandOrControl+,", false).ok
    ).toBeFalsy();
    expect(
      changeShortcut({}, "newNote", "Shift+CommandOrControl+,", true).ok
    ).toBeTruthy();
  });

  it("keeps ⌘D for the drawing's Duplicate", () => {
    expect(
      changeShortcut({}, "newNote", "CommandOrControl+D", true).ok
    ).toBeFalsy();
    expect(
      changeShortcut(
        { description: null },
        "newNote",
        "CommandOrControl+D",
        true
      ).ok
    ).toBeFalsy();
  });
});

describe("Recording Ctrl+Plus on Windows", () => {
  it("records a + typed with Shift as Ctrl+Plus, which the menu matcher runs", () => {
    const typed = {
      altKey: false,
      code: "Equal",
      ctrlKey: true,
      key: "+",
      metaKey: false,
      shiftKey: true,
    };

    const recorded = recordPress(typed, "app", false);

    expect(recorded).toStrictEqual({
      binding: "CommandOrControl+Plus",
      kind: "keys",
    });
    expect(
      changeShortcut({}, "newNote", "CommandOrControl+Plus", false).ok
    ).toBeTruthy();
  });
});

describe("writeOnCapture (#167, direction D)", () => {
  it("has no keys until asked for, so the capture keys open Quick Capture as always", () => {
    expect(resolveShortcuts({}, true).writeOnCapture).toBeNull();
  });

  it("takes a single tap of a modifier, written as the system writes it", () => {
    const change = changeShortcut({}, "writeOnCapture", "Shift", true);

    expect(change.ok && change.keys.writeOnCapture).toBe("Shift");
    expect(bindingText("Shift", true)).toBe("⇧");
    expect(bindingText("Command", true)).toBe("⌘");
  });

  it("takes a key combination, as a global shortcut does", () => {
    expect(
      changeShortcut({}, "writeOnCapture", "Control+Alt+N", true).ok
    ).toBeTruthy();
  });

  it("refuses a double tap, which starts a capture", () => {
    expect(
      changeShortcut({}, "writeOnCapture", "DoubleShift", true).ok
    ).toBeFalsy();
  });

  it("is the only shortcut a single tap may be", () => {
    expect(changeShortcut({}, "toggleShelf", "Shift", true).ok).toBeFalsy();
    expect(changeShortcut({}, "newNote", "Control", true).ok).toBeFalsy();
  });

  it("works on Windows too, but not as a tap of the Windows key, which opens Start", () => {
    expect(
      resolveShortcuts({ writeOnCapture: "Shift" }, false).writeOnCapture
    ).toBe("Shift");
    expect(
      changeShortcut({}, "writeOnCapture", "Control", false).ok
    ).toBeTruthy();
    expect(
      changeShortcut({}, "writeOnCapture", "Command", false).ok
    ).toBeFalsy();
    expect(
      changeShortcut({}, "writeOnCapture", "Command", true).ok
    ).toBeTruthy();
    expect(bindingText("Shift", false)).toBe("Shift");
  });

  it("goes back to none on reset", () => {
    const reset = resetShortcut(
      { writeOnCapture: "Shift" },
      "writeOnCapture",
      true
    );

    expect(reset.ok && reset.keys.writeOnCapture).toBeNull();
  });
});
