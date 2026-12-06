import {
  countdownDue,
  countdownFraction,
  hoverCountdown,
  leftAt,
  startCountdown,
  stopCountdown,
} from "@shared/countdown";
import type { Countdown } from "@shared/countdown";
import { useEffect, useEffectEvent, useState } from "react";

const ignore = (): void => undefined;

/** How often the bar and the seconds are redrawn. */
const TICK_MS = 100;

/**
 * B's countdown in a quiet panel or card (src/shared/countdown.ts): `onDue`
 * runs once when it runs out. Without `totalMs` there is none.
 */
export const useQuietCountdown = (
  totalMs: number | undefined,
  onDue: () => void
) => {
  const [state, setState] = useState<Countdown | null>(() =>
    totalMs === undefined ? null : startCountdown(totalMs, performance.now())
  );

  const [now, setNow] = useState(() => performance.now());
  const due = useEffectEvent(onDue);

  const running = state !== null && !state.stopped;

  useEffect(() => {
    if (state === null || state.stopped || state.since === null) {
      return ignore;
    }

    const timer = setInterval(() => {
      const at = performance.now();

      setNow(at);

      if (countdownDue(state, at)) {
        clearInterval(timer);
        setState(stopCountdown(state, at));
        due();
      }
    }, TICK_MS);

    return () => {
      clearInterval(timer);
    };
  }, [state]);

  return {
    /** The bar's fill, 1 when full. */
    fraction: state === null ? 0 : countdownFraction(state, now),
    hover: (on: boolean): void => {
      setState((current) =>
        current === null
          ? current
          : hoverCountdown(current, on, performance.now())
      );
    },
    hovered: state?.hovered === true,
    running,
    secondsLeft:
      state === null ? 0 : Math.max(1, Math.ceil(leftAt(state, now) / 1000)),
    /** The user took the keyboard: it never saves by itself again. */
    stop: (): void => {
      setState((current) =>
        current === null || current.stopped
          ? current
          : stopCountdown(current, performance.now())
      );
    },
  };
};
