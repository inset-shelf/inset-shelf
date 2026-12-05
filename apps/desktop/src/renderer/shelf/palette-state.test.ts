import { describe, expect, it } from "vite-plus/test";

import type { PaletteChoice } from "./palette";
import { PALETTE_CLOSED, PALETTE_REOPEN, paletteStep } from "./palette-state";
import type {
  PaletteEvent,
  PaletteOrigin,
  PaletteState,
} from "./palette-state";

const origin: PaletteOrigin = { composing: true, returnTo: null };

const shortcuts: PaletteChoice = {
  kind: "action",
  run: { choice: { kind: "shortcuts" }, kind: "menu" },
};

const screenshot: PaletteChoice = {
  kind: "action",
  run: { command: { kind: "takeScreenshot" }, kind: "command" },
};

const toggle: PaletteEvent = { kind: "toggle", origin };
const dismiss: PaletteEvent = { choice: null, kind: "close" };

const steps = (...events: readonly PaletteEvent[]): PaletteState => {
  let state = PALETTE_CLOSED;

  for (const event of events) {
    state = paletteStep(state, event);
  }

  return state;
};

const held = (state: PaletteState): readonly PaletteChoice[] | null =>
  state.phase === "closing" ? state.held : null;

describe(paletteStep, () => {
  it("opens where it was asked for, and closes on the same keys", () => {
    expect(steps(toggle)).toStrictEqual({ origin, phase: "open" });
    expect(steps(toggle, toggle)).toStrictEqual({
      held: [],
      origin,
      phase: "closing",
    });
  });

  it("holds what was chosen, and every command pressed while it fades, until it has gone", () => {
    const fading = steps(
      toggle,
      { choice: shortcuts, kind: "close" },
      { choice: screenshot, kind: "hold" }
    );

    expect(held(fading)).toStrictEqual([shortcuts, screenshot]);
    expect(paletteStep(fading, { kind: "closed" })).toBe(PALETTE_CLOSED);
  });

  it("opens again after a dismissal when asked during the fade, and not when asked twice", () => {
    expect(held(steps(toggle, dismiss, toggle))).toStrictEqual([
      PALETTE_REOPEN,
    ]);
    expect(held(steps(toggle, dismiss, toggle, toggle))).toStrictEqual([]);
  });

  it("never opens again over what was chosen or pressed during the fade", () => {
    expect(
      held(steps(toggle, { choice: shortcuts, kind: "close" }, toggle))
    ).toStrictEqual([shortcuts]);
    expect(
      held(steps(toggle, dismiss, toggle, { choice: shortcuts, kind: "hold" }))
    ).toStrictEqual([shortcuts]);
  });

  it("keeps what it holds when the window loses focus or main shows an item during the fade", () => {
    const fading = steps(toggle, { choice: shortcuts, kind: "close" });

    expect(held(paletteStep(fading, dismiss))).toStrictEqual([shortcuts]);
    expect(paletteStep(PALETTE_CLOSED, dismiss)).toBe(PALETTE_CLOSED);
  });

  it("doesn't open again when the window loses focus or main shows an item after it was asked for during the fade", () => {
    expect(held(steps(toggle, dismiss, toggle, dismiss))).toStrictEqual([]);
  });
});
