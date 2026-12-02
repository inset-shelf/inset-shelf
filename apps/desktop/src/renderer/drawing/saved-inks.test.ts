import { HexColorSchema } from "@shared/shelf";
import { describe, expect, it } from "vite-plus/test";

import { dropInk, keepInk, readSavedInks, SAVED_INKS_MAX } from "./saved-inks";
import type { SavedInks } from "./saved-inks";

const VIOLET = HexColorSchema.parse("#7c3aed");
const TEAL = HexColorSchema.parse("#0d9488");
const PINK = HexColorSchema.parse("#db2777");
const LIME = HexColorSchema.parse("#84cc16");

const colors = (saved: SavedInks) => saved.map((ink) => ink.color);

const keepAll = (...hexes: readonly (typeof VIOLET)[]): SavedInks => {
  let saved: SavedInks = [];

  for (const hex of hexes) {
    saved = keepInk(saved, hex);
  }

  return saved;
};

describe(keepInk, () => {
  it("adds a new colour after the ones kept before it", () => {
    expect(colors(keepAll(VIOLET, TEAL))).toStrictEqual([VIOLET, TEAL]);
  });

  it("keeps a colour once, where it already is", () => {
    expect(colors(keepAll(VIOLET, TEAL, VIOLET))).toStrictEqual([VIOLET, TEAL]);
  });

  it("makes room by dropping the colour used longest ago, not the first kept", () => {
    expect(SAVED_INKS_MAX).toBe(3);

    // Violet was kept first but used again since; teal is the one left unused.
    const full = keepAll(VIOLET, TEAL, PINK, VIOLET);

    expect(colors(keepInk(full, LIME))).toStrictEqual([VIOLET, PINK, LIME]);
  });
});

describe(dropInk, () => {
  it("removes one colour and leaves the others in their places", () => {
    expect(colors(dropInk(keepAll(VIOLET, TEAL, PINK), TEAL))).toStrictEqual([
      VIOLET,
      PINK,
    ]);
  });
});

describe(readSavedInks, () => {
  it("reads what was stored", () => {
    const saved = keepAll(VIOLET, TEAL);

    expect(readSavedInks(JSON.stringify(saved))).toStrictEqual(saved);
  });

  it("reads nothing stored, or damaged storage, as no colours", () => {
    expect(readSavedInks(null)).toStrictEqual([]);
    expect(readSavedInks("{not json")).toStrictEqual([]);
    expect(
      readSavedInks(JSON.stringify([{ color: "red", used: 1 }]))
    ).toStrictEqual([]);
  });

  it("reads hex in any case as lowercase, once each, and no more than fit", () => {
    const stored = [
      { color: "#7C3AED", used: 1 },
      { color: "#7c3aed", used: 2 },
      { color: TEAL, used: 3 },
      { color: PINK, used: 4 },
      { color: LIME, used: 5 },
    ];

    expect(colors(readSavedInks(JSON.stringify(stored)))).toStrictEqual([
      TEAL,
      PINK,
      LIME,
    ]);
  });
});
