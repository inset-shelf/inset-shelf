import { describe, expect, it } from "vite-plus/test";

import {
  CAPTURE_STYLES,
  firstMove,
  isCaptureStyle,
  receiptTitle,
  withSelection,
} from "./capture-style";
import type { TapScene } from "./capture-style";

const scene = (change: Partial<TapScene>): TapScene => ({
  card: false,
  intent: "tap",
  quietCapture: false,
  receipt: false,
  style: "a",
  ...change,
});

describe("firstMove", () => {
  it("reads the selection when nothing of Inset's shows", () => {
    for (const style of ["a", "b", "c"] as const) {
      expect(firstMove(scene({ style }))).toBe("readSelection");
    }
  });

  it("A: the keys again while the receipt shows edit what it saved, before any copy", () => {
    expect(firstMove(scene({ receipt: true }))).toBe("editReceipt");
    expect(firstMove(scene({ card: true, receipt: true }))).toBe(
      "editReceipt"
    );
  });

  it("only A's receipt answers the keys again", () => {
    expect(firstMove(scene({ receipt: true, style: "c" }))).toBe(
      "readSelection"
    );
  });

  it("B: the keys again give the quiet panel the keyboard", () => {
    expect(firstMove(scene({ quietCapture: true, style: "b" }))).toBe(
      "captureKeyboard"
    );
  });

  it("a quiet card is added by A and a tap in C, and given the keyboard by B and a hold in C", () => {
    expect(firstMove(scene({ card: true }))).toBe("addCard");
    expect(firstMove(scene({ card: true, style: "c" }))).toBe("addCard");
    expect(firstMove(scene({ card: true, style: "b" }))).toBe("cardKeyboard");
    expect(firstMove(scene({ card: true, intent: "hold", style: "c" }))).toBe(
      "cardKeyboard"
    );
  });
});

describe("withSelection", () => {
  it("A and C save at once, B shows the quiet panel", () => {
    expect(withSelection("a", "tap")).toBe("saveNow");
    expect(withSelection("c", "tap")).toBe("saveNow");
    expect(withSelection("b", "tap")).toBe("showQuiet");
  });

  it("a hold always opens Quick Capture with the keyboard", () => {
    expect(withSelection("c", "hold")).toBe("openFocused");
  });
});

describe("receiptTitle", () => {
  it("tells A's user how to add a note, and C's only where it went", () => {
    expect(receiptTitle("a", "Inbox", "⇧⇧")).toBe(
      "Saved to Inbox · ⇧⇧ to add a note"
    );
    expect(receiptTitle("c", "Inbox", "⇧⇧")).toBe("Saved to Inbox");
  });
});

describe("isCaptureStyle", () => {
  it("accepts the four styles only", () => {
    for (const style of CAPTURE_STYLES) {
      expect(isCaptureStyle(style)).toBe(true);
    }

    expect(isCaptureStyle("d")).toBe(false);
  });
});
