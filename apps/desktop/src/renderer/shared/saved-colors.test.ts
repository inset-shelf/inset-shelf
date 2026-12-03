import { HexColorSchema } from "@shared/shelf";
import { describe, expect, it } from "vite-plus/test";

import {
  readSavedColors,
  SAVED_COLORS_MAX,
  saveColor,
  unsaveColor,
} from "./saved-colors";

const VIOLET = HexColorSchema.parse("#7c3aed");
const TEAL = HexColorSchema.parse("#0d9488");
const PINK = HexColorSchema.parse("#db2777");
const LIME = HexColorSchema.parse("#84cc16");

describe(saveColor, () => {
  it("saves a colour after the ones saved before it", () => {
    expect(saveColor([VIOLET], TEAL)).toStrictEqual([VIOLET, TEAL]);
  });

  it("saves a colour once", () => {
    expect(saveColor([VIOLET, TEAL], VIOLET)).toStrictEqual([VIOLET, TEAL]);
  });

  it("never drops a saved colour to make room", () => {
    expect(SAVED_COLORS_MAX).toBe(3);
    expect(saveColor([VIOLET, TEAL, PINK], LIME)).toStrictEqual([
      VIOLET,
      TEAL,
      PINK,
    ]);
  });
});

describe(unsaveColor, () => {
  it("removes one colour and leaves the others in their places", () => {
    expect(unsaveColor([VIOLET, TEAL, PINK], TEAL)).toStrictEqual([
      VIOLET,
      PINK,
    ]);
  });
});

describe(readSavedColors, () => {
  it("reads what was stored", () => {
    expect(readSavedColors(JSON.stringify([VIOLET, TEAL]))).toStrictEqual([
      VIOLET,
      TEAL,
    ]);
  });

  it("reads nothing stored, or damaged storage, as no colours", () => {
    expect(readSavedColors(null)).toStrictEqual([]);
    expect(readSavedColors("{not json")).toStrictEqual([]);
    expect(readSavedColors(JSON.stringify(["red"]))).toStrictEqual([]);
  });

  it("reads hex in any case as lowercase, once each, and no more than fit", () => {
    expect(
      readSavedColors(JSON.stringify(["#7C3AED", "#7c3aed", TEAL, PINK, LIME]))
    ).toStrictEqual([VIOLET, TEAL, PINK]);
  });
});
