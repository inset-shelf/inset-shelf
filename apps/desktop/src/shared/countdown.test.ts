import { describe, expect, it } from "vite-plus/test";

import {
  countdownDue,
  countdownFraction,
  hoverCountdown,
  leftAt,
  RESUME_MIN_MS,
  startCountdown,
  stopCountdown,
} from "./countdown";

describe("countdown", () => {
  it("runs out after its length", () => {
    const state = startCountdown(3000, 1000);

    expect(countdownDue(state, 3999)).toBeFalsy();
    expect(countdownDue(state, 4000)).toBeTruthy();
    expect(countdownFraction(state, 2500)).toBe(0.5);
  });

  it("pauses while hovered and never runs out then", () => {
    const hovered = hoverCountdown(startCountdown(3000, 0), true, 2000);

    expect(leftAt(hovered, 60_000)).toBe(1000);
    expect(countdownDue(hovered, 60_000)).toBeFalsy();
  });

  it("resumes with time enough to see it go", () => {
    const left = hoverCountdown(
      hoverCountdown(startCountdown(3000, 0), true, 2900),
      false,
      10_000
    );

    expect(leftAt(left, 10_000)).toBe(RESUME_MIN_MS);
    expect(countdownDue(left, 10_000 + RESUME_MIN_MS)).toBeTruthy();
  });

  it("keeps more than the minimum when more was left", () => {
    const left = hoverCountdown(
      hoverCountdown(startCountdown(3000, 0), true, 500),
      false,
      700
    );

    expect(leftAt(left, 700)).toBe(2500);
  });

  it("stops for good once the user takes the keyboard", () => {
    const stopped = stopCountdown(startCountdown(3000, 0), 1000);

    expect(countdownDue(stopped, 10_000)).toBeFalsy();
    expect(hoverCountdown(stopped, true, 2000)).toBe(stopped);
    expect(
      countdownDue(hoverCountdown(stopped, false, 2000), 10_000)
    ).toBeFalsy();
  });
});
