import type { PaletteChoice } from "./palette";

/** Where the palette opened: focus goes back there, and the note field gets its own fields. */
export interface PaletteOrigin {
  readonly returnTo: HTMLElement | null;
  readonly composing: boolean;
}

/**
 * The palette closed, open, fading out, or gone with choices still to run.
 * While it fades it holds what was chosen and any command pressed meanwhile.
 * Once focus is back where it opened, they run one at a time, each after the
 * one before has selected and focused what it chose.
 */
export type PaletteState =
  | { readonly phase: "closed" }
  | { readonly phase: "open"; readonly origin: PaletteOrigin }
  | {
      readonly phase: "closing";
      readonly origin: PaletteOrigin;
      readonly held: readonly PaletteChoice[];
    }
  | {
      readonly phase: "running";
      readonly held: readonly [PaletteChoice, ...PaletteChoice[]];
    };

export type PaletteEvent =
  /** ⌘K or Command Palette in a menu: opens it, closes it when open, or asks again once it has gone. */
  | { readonly kind: "toggle"; readonly origin: PaletteOrigin }
  /** A row chosen, or the palette dismissed: Escape, the window losing focus, main showing an item. */
  | { readonly kind: "close"; readonly choice: PaletteChoice | null }
  /** A command to run once the palette has gone, closing it first when open. */
  | { readonly kind: "hold"; readonly choice: PaletteChoice }
  /** It has faded out and focus is back: what it held starts to run. */
  | { readonly kind: "closed" }
  /** The first choice it held has run. */
  | { readonly kind: "ran" }
  /** The quit prompt came: the palette closes, and nothing it held runs. */
  | { readonly kind: "drop" };

export const PALETTE_CLOSED: PaletteState = { phase: "closed" };

/** ⌘K again during the fade: the palette opens anew once it has gone. */
export const PALETTE_REOPEN: PaletteChoice = {
  kind: "action",
  run: { command: { kind: "palette" }, kind: "command" },
};

/**
 * What the fading palette holds after `event`. A reopen is held only alone,
 * after a dismissal: once something was chosen or pressed, that runs instead,
 * so the palette never opens again over what it opened. The window losing
 * focus or main showing an item drops a held reopen, as it would close the
 * palette, and keeps what else it holds.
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

  const kept = held.filter((choice) => choice !== PALETTE_REOPEN);

  if (event.kind === "hold") {
    return [...kept, event.choice];
  }

  return event.kind === "close" ? kept : held;
};

/** Whether the palette, while it shows, opened from the note field: it offers that note's fields. */
export const paletteComposing = (state: PaletteState): boolean =>
  (state.phase === "open" || state.phase === "closing") &&
  state.origin.composing;

/** Choices left to run, or closed when none are. */
const running = ([next, ...rest]: readonly PaletteChoice[]): PaletteState =>
  next === undefined
    ? PALETTE_CLOSED
    : { held: [next, ...rest], phase: "running" };

export const paletteStep = (
  state: PaletteState,
  event: PaletteEvent
): PaletteState => {
  if (event.kind === "drop") {
    return state.phase === "running" || state.phase === "closed"
      ? PALETTE_CLOSED
      : { held: [], origin: state.origin, phase: "closing" };
  }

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

  if (state.phase === "running") {
    if (event.kind === "closed") {
      return state;
    }

    if (event.kind === "ran") {
      return running(state.held.slice(1));
    }

    // Gone already, so ⌘K opens it again once what it holds has run.
    return running(
      event.kind === "toggle"
        ? [...state.held, PALETTE_REOPEN]
        : heldAfter(state.held, event)
    );
  }

  if (event.kind === "closed") {
    return running(state.held);
  }

  return event.kind === "ran"
    ? state
    : { ...state, held: heldAfter(state.held, event) };
};
