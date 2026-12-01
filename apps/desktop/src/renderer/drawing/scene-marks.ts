import { isHexColor, nearestHue } from "@shared/colors";
import type { DrawingMark, StrokeMark } from "@shared/drawing-scene";

import { LIGHT_PALETTE } from "./render";
import { COLORS } from "./sketch";
import type { Color, Mark, PinMark } from "./sketch";

const HUES = COLORS.filter((color) => color !== "ink");

/** The preset that stands in for any colour where only presets are known: ink for one with little colour in it. */
const nearestInk = (hex: string): Color =>
  nearestHue(hex, HUES, (color) => LIGHT_PALETTE[color], "ink");

/** A kept mark as the page holds it, its custom colour in place of the preset beside it. */
export const fromScene = (mark: DrawingMark): Mark => {
  if (mark.kind === "pin") {
    return mark;
  }

  const { customColor, ...rest } = mark;

  return { ...rest, color: customColor ?? rest.color };
};

/** A mark as a scene file keeps it: any colour beside its nearest preset, for builds that know only presets. */
export const toScene = (mark: Exclude<Mark, PinMark>): StrokeMark => {
  const { color } = mark;

  return isHexColor(color)
    ? { ...mark, color: nearestInk(color), customColor: color }
    : { ...mark, color };
};
