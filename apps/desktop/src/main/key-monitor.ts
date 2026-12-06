import { setTimeout as wait } from "node:timers/promises";

import { INITIAL_TAP_STATES, stepTaps } from "@shared/double-tap";
import type { TapModifier } from "@shared/double-tap";
import { uIOhook, UiohookKey } from "uiohook-napi";

/** Input seen anywhere, by kind only: a pointer button let go, a key held with Cmd, Ctrl or Alt, or another key. */
export type InputKind = "pointer" | "chord" | "key";

export interface KeyMonitor {
  /** Recall's watcher (src/main/front-watch.ts): no key code is passed on or kept. */
  readonly onActivity: (listener: (kind: InputKind) => void) => void;
  /** The double taps to answer, by modifier; the rest are ignored. */
  readonly setTaps: (taps: ReadonlyMap<TapModifier, () => void> | null) => void;
  readonly start: () => boolean;
  /** Sends Cmd+C (Ctrl+Insert on Windows) to the app in front. */
  readonly copy: () => void;
  /**
   * Sends a key no keyboard has, let go only, so the app in front does
   * nothing with it. Windows lets a program take the foreground only when
   * the last input was its own.
   */
  readonly nudge: () => void;
  /**
   * Resolves once no key is held, or after `maxMs`: a global shortcut fires
   * while its keys are down, and a copy sent then would carry them.
   */
  readonly released: (maxMs: number) => Promise<void>;
  readonly stop: () => void;
}

/** The hook's codes for the modifiers, named as KeyboardEvent.code names them. */
const MODIFIER_CODES = new Map<number, string>([
  [UiohookKey.Shift, "ShiftLeft"],
  [UiohookKey.ShiftRight, "ShiftRight"],
  [UiohookKey.Ctrl, "ControlLeft"],
  [UiohookKey.CtrlRight, "ControlRight"],
  [UiohookKey.Alt, "AltLeft"],
  [UiohookKey.AltRight, "AltRight"],
  [UiohookKey.Meta, "MetaLeft"],
  [UiohookKey.MetaRight, "MetaRight"],
]);

const ignore = (): void => undefined;

/** Polls the held keys while waiting for their release. */
const RELEASE_POLL_MS = 15;

/**
 * Watches for double taps on a modifier system-wide. On macOS the hook only
 * receives keys once the app has Accessibility access.
 */
export const createKeyMonitor = (): KeyMonitor => {
  let states = INITIAL_TAP_STATES;
  let running = false;
  let taps: ReadonlyMap<TapModifier, () => void> | null = null;
  const held = new Set<number>();
  let onActivity: (kind: InputKind) => void = ignore;

  // The synthetic copy is seen by the hook as other keys, which only resets the detectors.
  const handle = (type: "down" | "up") => (event: { keycode: number }) => {
    if (type === "down") {
      held.add(event.keycode);
    } else {
      held.delete(event.keycode);
    }

    const step = stepTaps(states, {
      at: Date.now(),
      code: MODIFIER_CODES.get(event.keycode) ?? "other",
      type,
    });

    ({ states } = step);

    if (step.fired !== null) {
      (taps?.get(step.fired) ?? ignore)();
    }
  };

  uIOhook.on("keydown", handle("down"));
  uIOhook.on("keyup", handle("up"));
  uIOhook.on("keydown", (event) => {
    onActivity(
      event.metaKey || event.ctrlKey || event.altKey ? "chord" : "key"
    );
  });
  uIOhook.on("mouseup", () => {
    onActivity("pointer");
  });

  return {
    onActivity: (listener) => {
      onActivity = listener;
    },
    copy: () => {
      // Windows' other copy shortcut: Ctrl+C would stop a program running in a terminal.
      if (process.platform === "darwin") {
        uIOhook.keyTap(UiohookKey.C, [UiohookKey.Meta]);
      } else {
        uIOhook.keyTap(UiohookKey.Insert, [UiohookKey.Ctrl]);
      }
    },
    nudge: () => {
      uIOhook.keyToggle(UiohookKey.F24, "up");
    },
    released: async (maxMs) => {
      // Without the hook there is nothing to watch: give the fingers a moment.
      if (!running) {
        await wait(Math.min(maxMs, 200));

        return;
      }

      const until = Date.now() + maxMs;

      while (held.size > 0 && Date.now() < until) {
        // oxlint-disable-next-line no-await-in-loop -- polls until the keys are up.
        await wait(RELEASE_POLL_MS);
      }
    },
    setTaps: (next) => {
      taps = next;
      states = INITIAL_TAP_STATES;
    },
    start: () => {
      if (running) {
        return true;
      }

      try {
        uIOhook.start();
        running = true;
      } catch {
        running = false;
      }

      return running;
    },
    stop: () => {
      if (running) {
        uIOhook.stop();
        running = false;
        held.clear();
      }
    },
  };
};
