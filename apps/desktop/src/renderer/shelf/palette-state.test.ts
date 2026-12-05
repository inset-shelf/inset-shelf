import { describe, expect, it } from "vite-plus/test";

import { PALETTE_CLOSED, paletteStep } from "./palette-state";
import type {
  PaletteEvent,
  PaletteOrigin,
  PaletteState,
} from "./palette-state";

const origin: PaletteOrigin = {
  composing: true,
  returnTo: { opener: null, owner: null },
};

const toggle: PaletteEvent = { kind: "toggle", origin };
const close: PaletteEvent = { kind: "close" };

const steps = (...events: readonly PaletteEvent[]): PaletteState => {
  let state = PALETTE_CLOSED;

  for (const event of events) {
    state = paletteStep(state, event);
  }

  return state;
};

describe(paletteStep, () => {
  it("opens where it was asked for, each time anew", () => {
    expect(steps(toggle)).toStrictEqual({ origin, turn: 1 });
    expect(steps(toggle, close, toggle)).toStrictEqual({ origin, turn: 2 });
  });

  it("closes on the same keys or a dismissal, also in the turn it opened", () => {
    expect(steps(toggle, toggle)).toStrictEqual({ origin: null, turn: 1 });
    expect(steps(toggle, close)).toStrictEqual({ origin: null, turn: 1 });
  });

  it("stays as it is when closed again", () => {
    const closed = steps(toggle, close);

    expect(paletteStep(closed, close)).toBe(closed);
    expect(paletteStep(PALETTE_CLOSED, close)).toBe(PALETTE_CLOSED);
  });
});
