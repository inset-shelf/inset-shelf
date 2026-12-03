import { describe, expect, it } from "vite-plus/test";

import { pinKey, viewKey } from "./drawing-keys";
import type { DrawingKeyPress } from "./drawing-keys";
import { resolveShortcuts } from "./keybindings";
import { DRAWING_TOOL_KEYS, shortcutSheet } from "./shortcuts";

const toolKeys = Object.values(DRAWING_TOOL_KEYS);

describe("drawing tool keys", () => {
  it("gives every tool its own letter and leaves the digits to the pins", () => {
    expect([
      new Set(toolKeys).size === toolKeys.length,
      toolKeys.filter((key) => /^[0-9]$/u.test(key)),
    ]).toStrictEqual([true, []]);
  });

  it("lists every tool's letter on the Keyboard Shortcuts sheet", () => {
    const listed = new Set(
      shortcutSheet(true, resolveShortcuts({}, true))
        .flatMap((group) => group.rows)
        .flatMap((row) => row.keys)
    );

    expect(toolKeys.filter((key) => !listed.has(key))).toStrictEqual([]);
  });
});

const press = (
  key: string,
  code: string,
  modifiers: Partial<DrawingKeyPress> = {}
): DrawingKeyPress => ({
  altKey: false,
  code,
  ctrlKey: false,
  key,
  metaKey: false,
  shiftKey: false,
  ...modifiers,
});

describe(viewKey, () => {
  it("zooms with ⌘ and the character typed, on a US and a Swiss German layout", () => {
    const meta = { metaKey: true };
    const shifted = { metaKey: true, shiftKey: true };

    expect([
      viewKey(press("=", "Equal", meta), true),
      viewKey(press("+", "Equal", shifted), true),
      // Swiss German: + is ⇧1 and = is ⇧0.
      viewKey(press("+", "Digit1", shifted), true),
      viewKey(press("=", "Digit0", shifted), true),
      viewKey(press("-", "Minus", meta), true),
      viewKey(press("0", "Digit0", meta), true),
    ]).toStrictEqual([
      "zoomIn",
      "zoomIn",
      "zoomIn",
      "zoomIn",
      "zoomOut",
      "resetZoom",
    ]);
  });

  it("uses Ctrl on Windows, and leaves ⌘ there and Ctrl on a Mac alone", () => {
    expect([
      viewKey(press("=", "Equal", { ctrlKey: true }), false),
      viewKey(press("=", "Equal", { metaKey: true }), false),
      viewKey(press("=", "Equal", { ctrlKey: true }), true),
    ]).toStrictEqual(["zoomIn", null, null]);
  });

  it("fits everything on ⇧1 by the key's place, whatever it types", () => {
    const shift = { shiftKey: true };

    expect([
      viewKey(press("!", "Digit1", shift), true),
      viewKey(press("+", "Digit1", shift), true),
      viewKey(press("1", "Digit1", shift), false),
      viewKey(press("1", "Digit1"), true),
    ]).toStrictEqual(["zoomToFit", "zoomToFit", "zoomToFit", null]);
  });
});

describe(pinKey, () => {
  it("selects pins 1–9 by the digit typed, never on ⇧1, and with Shift where digits need it (AZERTY)", () => {
    const shift = { shiftKey: true };

    expect([
      pinKey(press("1", "Digit1"), true),
      pinKey(press("9", "Digit9"), true),
      pinKey(press("1", "Digit1", shift), true),
      pinKey(press("2", "Digit2", shift), false),
      pinKey(press("2", "Digit2", { metaKey: true }), true),
      pinKey(press("0", "Digit0"), true),
    ]).toStrictEqual([0, 8, null, 1, null, null]);
  });
});
