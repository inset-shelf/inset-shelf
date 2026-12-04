import type { PaletteChoice } from "./palette";

/** Where the palette opened: focus goes back there, and the note field gets its own fields. */
export interface PaletteOrigin {
  readonly returnTo: HTMLElement | null;
  readonly composing: boolean;
}

/**
 * The palette closed, open, or fading out. While it fades it holds what was
 * chosen and any command pressed meanwhile, to run once focus is back where
 * it opened.
 */
export type PaletteState =
  | { readonly phase: "closed" }
  | { readonly phase: "open"; readonly origin: PaletteOrigin }
  | {
      readonly phase: "closing";
      readonly origin: PaletteOrigin;
      readonly held: readonly PaletteChoice[];
    };

export type PaletteEvent =
  /** ⌘K or Command Palette in a menu: opens it, closes it when open, or asks again once it has gone. */
  | { readonly kind: "toggle"; readonly origin: PaletteOrigin }
  /** A row chosen, or the palette dismissed: Escape, the window losing focus, main showing an item. */
  | { readonly kind: "close"; readonly choice: PaletteChoice | null }
  /** A command to run once the palette has gone, closing it first when open. */
  | { readonly kind: "hold"; readonly choice: PaletteChoice }
  /** It has faded out and focus is back: what it held runs now. */
  | { readonly kind: "closed" };

export const PALETTE_CLOSED: PaletteState = { phase: "closed" };

/** ⌘K again during the fade: the palette opens anew once it has gone. */
export const PALETTE_REOPEN: PaletteChoice = {
  kind: "action",
  run: { command: { kind: "palette" }, kind: "command" },
};

/**
 * What the fading palette holds after `event`. A reopen is held only alone,
 * after a dismissal: once something was chosen or pressed, that runs instead,
 * so the palette never opens again over what it opened.
 */
const heldAfter = (
  held: readonly PaletteChoice[],
  event: PaletteEvent
): readonly PaletteChoice[] => {
  if (event.kind === "toggle") {
    if (held.length === 0) {
      return [PALETTE_REOPEN];
    }

    return held[0] === PALETTE_REOPEN ? [] : held;
  }

  if (event.kind === "hold") {
    return [
      ...held.filter((choice) => choice !== PALETTE_REOPEN),
      event.choice,
    ];
  }

  return held;
};

export const paletteStep = (
  state: PaletteState,
  event: PaletteEvent
): PaletteState => {
  if (state.phase === "closed") {
    return event.kind === "toggle"
      ? { origin: event.origin, phase: "open" }
      : state;
  }

  if (state.phase === "open") {
    if (event.kind === "toggle") {
      return { held: [], origin: state.origin, phase: "closing" };
    }

    if (event.kind === "close" || event.kind === "hold") {
      return {
        held: event.choice === null ? [] : [event.choice],
        origin: state.origin,
        phase: "closing",
      };
    }

    return state;
  }

  return event.kind === "closed"
    ? PALETTE_CLOSED
    : { ...state, held: heldAfter(state.held, event) };
};
