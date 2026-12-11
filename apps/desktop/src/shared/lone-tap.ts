import { TAP_MODIFIERS } from "./double-tap";
import type { CodeKeyEvent, TapModifier } from "./double-tap";

/**
 * A single tap of a modifier, as the key that writes a note on the last
 * capture (issue #167, direction D): pressed and let go with no other key
 * between, and the very next key once it is watched for. Anything else
 * first ends the watch, so Shift held for a capital never counts, and a
 * tap that counted can't start a double tap.
 */
export interface LoneTapState {
  /** The modifiers a tap may be of; none while nothing is watched. */
  readonly watching: readonly TapModifier[];
  /** The modifier pressed, while it is down alone. */
  readonly down: { readonly modifier: TapModifier; readonly at: number } | null;
}

/** Longer than this is holding the key, not tapping it. */
export const LONE_TAP_MAX_MS = 600;

export const DISARMED_LONE_TAP: LoneTapState = { down: null, watching: [] };

/** Watches for a tap of `modifier` as the next key. */
export const armLoneTap = (modifier: TapModifier): LoneTapState => ({
  down: null,
  watching: [modifier],
});

/** Watches for a tap of any modifier, as Keyboard Shortcuts records one. */
export const armAnyLoneTap = (): LoneTapState => ({
  down: null,
  watching: TAP_MODIFIERS,
});

/** The modifier a key (KeyboardEvent.code, or the same name from the system hook) is, or null for any other key. */
export const modifierOfCode = (code: string): TapModifier | null => {
  const side = /^(?<name>Alt|Control|Meta|Shift)(?:Left|Right)$/u.exec(code)
    ?.groups?.name;

  if (side === undefined) {
    return null;
  }

  return side === "Meta"
    ? "Command"
    : (TAP_MODIFIERS.find((modifier) => modifier === side) ?? null);
};

export interface LoneTapStep {
  readonly state: LoneTapState;
  /** The modifier tapped alone, if this event ended such a tap. */
  readonly fired: TapModifier | null;
}

const same = (state: LoneTapState): LoneTapStep => ({ fired: null, state });

const ended: LoneTapStep = { fired: null, state: DISARMED_LONE_TAP };

export const stepLoneTap = (
  state: LoneTapState,
  event: CodeKeyEvent
): LoneTapStep => {
  if (state.watching.length === 0) {
    return same(state);
  }

  const modifier = modifierOfCode(event.code);

  if (event.type === "down") {
    if (state.down === null) {
      // The very next key: a watched modifier starts a tap, anything else ends the watch.
      return modifier !== null && state.watching.includes(modifier)
        ? same({ ...state, down: { at: event.at, modifier } })
        : ended;
    }

    // The key repeating while held, or its other side, is still the one tap.
    return modifier === state.down.modifier ? same(state) : ended;
  }

  // A key let go that went down before the watch began says nothing.
  if (state.down === null || modifier !== state.down.modifier) {
    return same(state);
  }

  return {
    fired:
      event.at - state.down.at <= LONE_TAP_MAX_MS ? state.down.modifier : null,
    state: DISARMED_LONE_TAP,
  };
};
