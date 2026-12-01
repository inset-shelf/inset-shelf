/** Key events reduced to what the detector needs: which copy of the watched modifier (left or right), or any other key. */
export interface TapKeyEvent {
  readonly type: "down" | "up";
  readonly key: "left" | "right" | "other";
  readonly at: number;
}

/** A tap is a short press of the modifier alone; two taps close together make a double tap. */
export const TAP_MAX_MS = 250;
export const GAP_MAX_MS = 400;

export interface TapState {
  readonly held: readonly ("left" | "right")[];
  readonly pressedAt: number;
  /** Another key went down while the modifier was held, as in typing a capital. */
  readonly spoiled: boolean;
  readonly lastTapAt: number | null;
}

export const INITIAL_TAP_STATE: TapState = {
  held: [],
  lastTapAt: null,
  pressedAt: 0,
  spoiled: false,
};

export interface TapStep {
  readonly state: TapState;
  readonly fired: boolean;
}

const rest = (state: TapState): TapStep => ({ fired: false, state });

/** Fires on the release of the second tap, so a synthetic copy afterwards carries no modifier. */
export const stepTap = (state: TapState, event: TapKeyEvent): TapStep => {
  if (event.key === "other") {
    return event.type === "down"
      ? rest({ ...state, lastTapAt: null, spoiled: state.held.length > 0 })
      : rest(state);
  }

  if (event.type === "down") {
    if (state.held.includes(event.key)) {
      return rest(state);
    }

    return state.held.length === 0
      ? rest({
          ...state,
          held: [event.key],
          pressedAt: event.at,
          spoiled: false,
        })
      : rest({ ...state, held: [...state.held, event.key], spoiled: true });
  }

  const held = state.held.filter((key) => key !== event.key);

  if (held.length > 0 || held.length === state.held.length) {
    return rest({ ...state, held });
  }

  const tapped = !state.spoiled && event.at - state.pressedAt <= TAP_MAX_MS;

  if (!tapped) {
    return rest({ ...state, held, lastTapAt: null });
  }

  if (state.lastTapAt !== null && event.at - state.lastTapAt <= GAP_MAX_MS) {
    return { fired: true, state: { ...INITIAL_TAP_STATE } };
  }

  return rest({ ...state, held, lastTapAt: event.at });
};

/** The modifiers a double tap can be made of. The Windows key is left out: a tap on it opens Start. */
export const TAP_MODIFIERS = ["Shift", "Control", "Alt", "Command"] as const;

export type TapModifier = (typeof TAP_MODIFIERS)[number];

/** The physical keys (KeyboardEvent.code) of each modifier, left then right. */
const TAP_CODES: Readonly<Record<TapModifier, readonly [string, string]>> = {
  Alt: ["AltLeft", "AltRight"],
  Command: ["MetaLeft", "MetaRight"],
  Control: ["ControlLeft", "ControlRight"],
  Shift: ["ShiftLeft", "ShiftRight"],
};

export type TapStates = Readonly<Record<TapModifier, TapState>>;

export const INITIAL_TAP_STATES: TapStates = {
  Alt: INITIAL_TAP_STATE,
  Command: INITIAL_TAP_STATE,
  Control: INITIAL_TAP_STATE,
  Shift: INITIAL_TAP_STATE,
};

export interface CodeKeyEvent {
  readonly type: "down" | "up";
  /** KeyboardEvent.code, or the same name for a key the system hook reports. */
  readonly code: string;
  readonly at: number;
}

const sideOf = (modifier: TapModifier, code: string): TapKeyEvent["key"] => {
  const [left, right] = TAP_CODES[modifier];

  if (code === left) {
    return "left";
  }

  return code === right ? "right" : "other";
};

export interface TapsStep {
  readonly states: TapStates;
  /** The modifier tapped twice, if any. */
  readonly fired: TapModifier | null;
}

/** Steps one detector per modifier. */
export const stepTaps = (states: TapStates, event: CodeKeyEvent): TapsStep => {
  let fired: TapModifier | null = null;
  const next = { ...states };

  for (const modifier of TAP_MODIFIERS) {
    const step = stepTap(states[modifier], {
      at: event.at,
      key: sideOf(modifier, event.code),
      type: event.type,
    });

    next[modifier] = step.state;

    if (step.fired) {
      fired = modifier;
    }
  }

  return { fired, states: next };
};
