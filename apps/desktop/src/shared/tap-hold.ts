import { HOLD_MS } from "./capture-style";
import { GAP_MAX_MS, TAP_MAX_MS } from "./double-tap";
import type { TapState } from "./double-tap";

/**
 * C's "tap, then hold": a clean tap of the modifier, then a second press
 * started soon after and held for HOLD_MS with nothing else pressed or
 * clicked. It reads the double-tap detector's own state (src/shared/double-tap.ts):
 * a key pressed meanwhile spoils that press and forgets the tap, so Shift held
 * to type a capital never counts.
 *
 * `pointerAt` is the last mouse button pressed anywhere: Shift held for a
 * Shift-click doesn't count either.
 */
export const holdDue = (
  state: TapState,
  now: number,
  pointerAt: number | null
): boolean => {
  if (
    state.held.length !== 1 ||
    state.spoiled ||
    state.lastTapAt === null ||
    state.pressedAt - state.lastTapAt > GAP_MAX_MS ||
    state.pressedAt < state.lastTapAt
  ) {
    return false;
  }

  // The first tap's press began at most TAP_MAX_MS before its release.
  if (pointerAt !== null && pointerAt >= state.lastTapAt - TAP_MAX_MS) {
    return false;
  }

  return now - state.pressedAt >= HOLD_MS;
};

/** Whether this press could become a hold: worth a timer that checks it at HOLD_MS. */
export const holdMayStart = (state: TapState): boolean =>
  state.held.length === 1 &&
  !state.spoiled &&
  state.lastTapAt !== null &&
  state.pressedAt >= state.lastTapAt &&
  state.pressedAt - state.lastTapAt <= GAP_MAX_MS;

/** After a hold fired: its release must not count as a tap, nor start a new double tap. */
export const afterHold = (state: TapState): TapState => ({
  ...state,
  lastTapAt: null,
  spoiled: true,
});
