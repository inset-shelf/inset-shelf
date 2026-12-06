import { describe, expect, it } from "vite-plus/test";

import {
  armAnyLoneTap,
  armLoneTap,
  DISARMED_LONE_TAP,
  LONE_TAP_MAX_MS,
  stepLoneTap,
} from "./lone-tap";
import type { LoneTapState } from "./lone-tap";

type Step = [type: "down" | "up", code: string, at: number];

/** What fired, in order, from a start. */
const run = (from: LoneTapState, steps: readonly Step[]) => {
  let state = from;
  const fired: string[] = [];

  for (const [type, code, at] of steps) {
    const step = stepLoneTap(state, { at, code, type });

    ({ state } = step);

    if (step.fired !== null) {
      fired.push(step.fired);
    }
  }

  return { fired, state };
};

describe(stepLoneTap, () => {
  it("counts the watched modifier pressed and let go alone, as the next key", () => {
    const { fired, state } = run(armLoneTap("Shift"), [
      ["down", "ShiftLeft", 0],
      ["up", "ShiftLeft", 90],
    ]);

    expect(fired).toStrictEqual(["Shift"]);
    // Counted once: it watches for nothing more, so a fourth Shift starts nothing.
    expect(state).toStrictEqual(DISARMED_LONE_TAP);
  });

  it("never counts Shift held for a capital", () => {
    expect(
      run(armLoneTap("Shift"), [
        ["down", "ShiftLeft", 0],
        ["down", "KeyA", 40],
        ["up", "KeyA", 80],
        ["up", "ShiftLeft", 120],
      ]).fired
    ).toStrictEqual([]);
  });

  it("is over once any other key comes first", () => {
    expect(
      run(armLoneTap("Shift"), [
        ["down", "KeyH", 0],
        ["up", "KeyH", 40],
        ["down", "ShiftLeft", 100],
        ["up", "ShiftLeft", 160],
      ]).fired
    ).toStrictEqual([]);
  });

  it("is over when another modifier comes first", () => {
    expect(
      run(armLoneTap("Shift"), [
        ["down", "ControlLeft", 0],
        ["up", "ControlLeft", 40],
        ["down", "ShiftLeft", 100],
        ["up", "ShiftLeft", 160],
      ]).fired
    ).toStrictEqual([]);
  });

  it("is a hold, not a tap, past its time", () => {
    expect(
      run(armLoneTap("Command"), [
        ["down", "MetaLeft", 0],
        ["up", "MetaLeft", LONE_TAP_MAX_MS + 1],
      ]).fired
    ).toStrictEqual([]);
  });

  it("takes either side of the modifier and its key repeats", () => {
    expect(
      run(armLoneTap("Alt"), [
        ["down", "AltRight", 0],
        ["down", "AltRight", 30],
        ["up", "AltRight", 80],
      ]).fired
    ).toStrictEqual(["Alt"]);
  });

  it("ignores a key let go that went down before the watch", () => {
    expect(
      run(armLoneTap("Shift"), [
        ["up", "ShiftRight", 0],
        ["down", "ShiftLeft", 50],
        ["up", "ShiftLeft", 100],
      ]).fired
    ).toStrictEqual(["Shift"]);
  });

  it("does nothing while nothing is watched: the receipt went", () => {
    expect(
      run(DISARMED_LONE_TAP, [
        ["down", "ShiftLeft", 0],
        ["up", "ShiftLeft", 90],
      ]).fired
    ).toStrictEqual([]);
  });

  it("records any modifier tapped alone, for Keyboard Shortcuts", () => {
    expect(
      run(armAnyLoneTap(), [
        ["down", "ControlLeft", 0],
        ["up", "ControlLeft", 60],
      ]).fired
    ).toStrictEqual(["Control"]);
  });
});
