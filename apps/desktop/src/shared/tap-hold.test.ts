import { describe, expect, it } from "vite-plus/test";

import { HOLD_MS } from "./capture-style";
import { INITIAL_TAP_STATE, stepTap } from "./double-tap";
import type { TapKeyEvent, TapState } from "./double-tap";
import { afterHold, holdDue, holdMayStart } from "./tap-hold";

type Step = [type: TapKeyEvent["type"], key: TapKeyEvent["key"], at: number];

const after = (steps: readonly Step[]): TapState => {
  let state = INITIAL_TAP_STATE;

  for (const [type, key, at] of steps) {
    ({ state } = stepTap(state, { at, key, type }));
  }

  return state;
};

/** A tap at 0–80 ms, then the second press at 200 ms. */
const TAP_THEN_PRESS: readonly Step[] = [
  ["down", "left", 0],
  ["up", "left", 80],
  ["down", "left", 200],
];

describe("tap then hold", () => {
  it("is due once the second press is held for HOLD_MS", () => {
    const state = after(TAP_THEN_PRESS);

    expect(holdMayStart(state)).toBeTruthy();
    expect(holdDue(state, 200 + HOLD_MS - 1, null)).toBeFalsy();
    expect(holdDue(state, 200 + HOLD_MS, null)).toBeTruthy();
  });

  it("never fires for Shift held to type a capital", () => {
    const state = after([...TAP_THEN_PRESS, ["down", "other", 300]]);

    expect(holdMayStart(state)).toBeFalsy();
    expect(holdDue(state, 2000, null)).toBeFalsy();
  });

  it("needs a clean tap first: a capital typed before doesn't count as one", () => {
    const state = after([
      ["down", "left", 0],
      ["down", "other", 40],
      ["up", "other", 60],
      ["up", "left", 80],
      ["down", "left", 200],
    ]);

    expect(holdDue(state, 2000, null)).toBeFalsy();
  });

  it("needs the second press soon after the tap", () => {
    const state = after([
      ["down", "left", 0],
      ["up", "left", 80],
      ["down", "left", 1000],
    ]);

    expect(holdMayStart(state)).toBeFalsy();
    expect(holdDue(state, 3000, null)).toBeFalsy();
  });

  it("is not a hold when Shift is held for a Shift-click", () => {
    const state = after(TAP_THEN_PRESS);

    expect(holdDue(state, 2000, 400)).toBeFalsy();
    expect(holdDue(state, 2000, -500)).toBeTruthy();
  });

  it("is not due once let go: a plain double tap stays a double tap", () => {
    let state = after(TAP_THEN_PRESS);
    const step = stepTap(state, { at: 280, key: "left", type: "up" });

    expect(step.fired).toBeTruthy();
    ({ state } = step);
    expect(holdDue(state, 2000, null)).toBeFalsy();
  });

  it("its release after firing is no tap", () => {
    const held = afterHold(after(TAP_THEN_PRESS));
    const step = stepTap(held, { at: 900, key: "left", type: "up" });

    expect(step.fired).toBeFalsy();
    expect(step.state.lastTapAt).toBeNull();
  });

  it("is not two keys at once", () => {
    const state = after([...TAP_THEN_PRESS, ["down", "right", 250]]);

    expect(holdDue(state, 2000, null)).toBeFalsy();
  });
});
