/**
 * B's countdown: the quiet panel and the quiet screenshot card save
 * themselves when it runs out. The pointer on them pauses it; taking the
 * keyboard (a click, or the capture keys again) stops it for good.
 */
export interface Countdown {
  /** The full length, for the bar. */
  readonly totalMs: number;
  /** Time left when it last paused or started. */
  readonly leftMs: number;
  /** When it last started running; null while paused or stopped. */
  readonly since: number | null;
  readonly hovered: boolean;
  /** The user took the keyboard: it never saves by itself again. */
  readonly stopped: boolean;
}

/** After the pointer leaves, at least this long is left, so the user sees it going. */
export const RESUME_MIN_MS = 1500;

export const startCountdown = (totalMs: number, now: number): Countdown => ({
  hovered: false,
  leftMs: totalMs,
  since: now,
  stopped: false,
  totalMs,
});

/** Time left at `now`. */
export const leftAt = (state: Countdown, now: number): number =>
  state.since === null
    ? state.leftMs
    : Math.max(0, state.leftMs - (now - state.since));

export const hoverCountdown = (
  state: Countdown,
  on: boolean,
  now: number
): Countdown => {
  if (state.stopped || state.hovered === on) {
    return state;
  }

  return on
    ? { ...state, hovered: true, leftMs: leftAt(state, now), since: null }
    : {
        ...state,
        hovered: false,
        leftMs: Math.max(state.leftMs, RESUME_MIN_MS),
        since: now,
      };
};

export const stopCountdown = (state: Countdown, now: number): Countdown => ({
  ...state,
  leftMs: leftAt(state, now),
  since: null,
  stopped: true,
});

/** Whether it ran out: the panel saves itself now. */
export const countdownDue = (state: Countdown, now: number): boolean =>
  !state.stopped && state.since !== null && leftAt(state, now) <= 0;

/** The bar's fill, 1 when full. */
export const countdownFraction = (state: Countdown, now: number): number =>
  state.totalMs <= 0 ? 0 : leftAt(state, now) / state.totalMs;
