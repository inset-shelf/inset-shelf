import { setTimeout as wait } from "node:timers/promises";

import {
  INITIAL_TAP_STATE,
  INITIAL_TAP_STATES,
  stepTaps,
} from "@shared/double-tap";
import type { TapModifier } from "@shared/double-tap";
import { armLoneTap, DISARMED_LONE_TAP, stepLoneTap } from "@shared/lone-tap";
import { uIOhook, UiohookKey } from "uiohook-napi";

/** Input seen anywhere, by kind only: a pointer button let go, a key held with Cmd, Ctrl or Alt, or another key. */
export type InputKind = "pointer" | "chord" | "key";

export interface KeyMonitor {
  /** Recall's watcher (src/main/front-watch.ts): no key code is passed on or kept. */
  readonly onActivity: (listener: (kind: InputKind) => void) => void;
  /** The double taps to answer, by modifier; the rest are ignored. */
  readonly setTaps: (taps: ReadonlyMap<TapModifier, () => void> | null) => void;
  /**
   * The single tap that writes a note on the last capture (src/shared/lone-tap.ts), or none. It is
   * watched for as the very next key once a double tap fired, or once `armSecondKey` is called.
   */
  readonly setSecondKey: (
    modifier: TapModifier | null,
    onTap: () => void
  ) => void;
  /** Watches for the second key from now: the capture keys were a combination, not a tap. */
  readonly armSecondKey: () => void;
  /** Stops watching: the receipt went, or the capture saved nothing. */
  readonly disarmSecondKey: () => void;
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

/**
 * The copy Inset sends (Cmd+C, or Ctrl+Insert on Windows), as the hook sees it a moment after: the
 * modifier down, the key down and up, the modifier up. Those four events, in that order, are no
 * keys of the user's, so they don't end the watch for the second key; any other key still counts.
 */
/**
 * Insert as the hook reports the one Inset sends on Windows: 0xEE52 there (measured on Windows 11,
 * issue #167), not UiohookKey.Insert (0x0E52), which a keyboard's own Insert key gives.
 */
const SENT_INSERT = 0xee_52;

interface Echo {
  /** The codes the hook may report it with. */
  readonly keycodes: readonly number[];
  readonly type: "down" | "up";
}

const copyEcho = (): readonly Echo[] => {
  const [modifier, key]: readonly [readonly number[], readonly number[]] =
    process.platform === "darwin"
      ? [[UiohookKey.Meta], [UiohookKey.C]]
      : [[UiohookKey.Ctrl], [UiohookKey.Insert, SENT_INSERT]];

  return [
    { keycodes: modifier, type: "down" },
    { keycodes: key, type: "down" },
    { keycodes: key, type: "up" },
    { keycodes: modifier, type: "up" },
  ];
};

/** How long after sending a copy its events may still reach the hook. */
const COPY_ECHO_MS = 300;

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
  let secondKey: TapModifier | null = null;
  let onSecondKey: () => void = ignore;
  let lone = DISARMED_LONE_TAP;
  let copiedAt = Number.NEGATIVE_INFINITY;

  // The copy's events still to come, in order.
  let echoes: readonly Echo[] = [];

  const held = new Set<number>();
  let onActivity: (kind: InputKind) => void = ignore;

  // The synthetic copy is seen by the hook as other keys, which only resets the detectors.
  const handle = (type: "down" | "up") => (event: { keycode: number }) => {
    if (type === "down") {
      held.add(event.keycode);
    } else {
      held.delete(event.keycode);
    }

    const at = Date.now();
    const code = MODIFIER_CODES.get(event.keycode) ?? "other";
    const [next, ...rest] = echoes;

    const echo =
      next !== undefined &&
      next.keycodes.includes(event.keycode) &&
      next.type === type &&
      at - copiedAt < COPY_ECHO_MS;

    if (echo) {
      echoes = rest;
    }

    const second = echo
      ? { fired: null, state: lone }
      : stepLoneTap(lone, { at, code, type });

    lone = second.state;

    const step = stepTaps(states, { at, code, type });

    ({ states } = step);

    if (second.fired !== null) {
      // The tap that wrote a note can't also be the first of a new double tap: Shift ×3 is save and write.
      states = { ...states, [second.fired]: INITIAL_TAP_STATE };
      onSecondKey();

      return;
    }

    if (step.fired !== null) {
      if (secondKey !== null) {
        lone = armLoneTap(secondKey);
      }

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
  // A click or a drag to select something else ends the watch for the second key, as any key does.
  uIOhook.on("mousedown", () => {
    lone = DISARMED_LONE_TAP;
  });

  return {
    onActivity: (listener) => {
      onActivity = listener;
    },
    armSecondKey: () => {
      if (secondKey !== null) {
        lone = armLoneTap(secondKey);
      }
    },
    disarmSecondKey: () => {
      lone = DISARMED_LONE_TAP;
    },
    setSecondKey: (modifier, onTap) => {
      secondKey = modifier;
      onSecondKey = onTap;
      lone = DISARMED_LONE_TAP;
    },
    copy: () => {
      copiedAt = Date.now();
      echoes = copyEcho();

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
