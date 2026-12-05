import type { ItemId } from "@shared/shelf";

/** Where focus goes back to when a menu closes: the button that opened it, else the item it belongs to. */
export interface MenuReturn {
  readonly opener: HTMLElement | null;
  readonly owner: ItemId | null;
}

/** Where the palette opened: focus goes back there, and the note field gets its own fields. */
export interface PaletteOrigin {
  readonly returnTo: MenuReturn;
  readonly composing: boolean;
}

/** The palette open from `origin`, or closed. `turn` counts its openings, so each opening mounts it anew. */
export interface PaletteState {
  readonly origin: PaletteOrigin | null;
  readonly turn: number;
}

export type PaletteEvent =
  /** ⌘K or Command Palette in a menu: opens it, or closes it when open. */
  | { readonly kind: "toggle"; readonly origin: PaletteOrigin }
  /** A row chosen, Escape, the window losing focus, main showing an item, the quit prompt. */
  | { readonly kind: "close" };

export const PALETTE_CLOSED: PaletteState = { origin: null, turn: 0 };

export const paletteStep = (
  state: PaletteState,
  event: PaletteEvent
): PaletteState => {
  if (state.origin === null) {
    return event.kind === "toggle"
      ? { origin: event.origin, turn: state.turn + 1 }
      : state;
  }

  return { origin: null, turn: state.turn };
};
