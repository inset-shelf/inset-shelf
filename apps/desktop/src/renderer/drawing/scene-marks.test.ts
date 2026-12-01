import { parseSceneFile, sceneFileText } from "@shared/drawing-scene";
import { HexColorSchema } from "@shared/shelf";
import { describe, expect, it } from "vite-plus/test";

import { fromScene, toScene } from "./scene-marks";
import type { Mark } from "./sketch";

const VIOLET = HexColorSchema.parse("#7c3aed");
const GREY = HexColorSchema.parse("#808080");

const MARKS = [
  {
    color: VIOLET,
    from: { x: 1, y: 2 },
    kind: "arrow",
    to: { x: 30, y: 40 },
    width: 3,
  },
  { at: { x: 5, y: 6 }, color: GREY, kind: "text", size: 12, text: "Here" },
  { color: "red", kind: "pen", points: [{ x: 0, y: 0 }], width: 7 },
] as const satisfies readonly Mark[];

const reopened = (marks: readonly Exclude<Mark, { kind: "pin" }>[]) =>
  parseSceneFile(
    new TextEncoder().encode(sceneFileText(marks.map(toScene)))
  )?.map(fromScene);

describe(toScene, () => {
  it("keeps any colour beside the nearest preset ink, and a preset alone", () => {
    expect(
      MARKS.map(toScene).map(({ color, customColor }) => ({
        color,
        customColor,
      }))
    ).toStrictEqual([
      { color: "blue", customColor: VIOLET },
      { color: "ink", customColor: GREY },
      { color: "red", customColor: undefined },
    ]);
  });

  it("comes back as it was drawn once saved and opened again", () => {
    expect(reopened(MARKS)).toStrictEqual(MARKS);
  });
});
