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
    expect(paletteStep(fading, { kind: "closed" })).toStrictEqual({
      held: [shortcuts, screenshot],
      phase: "running",
    });
  });

  it("runs what it held one at a time once it has gone, and closes after the last", () => {
    const gone = steps(
      toggle,
      { choice: shortcuts, kind: "close" },
      { choice: screenshot, kind: "hold" },
      { kind: "closed" }
    );

    expect(paletteStep(gone, { kind: "ran" })).toStrictEqual({
      held: [screenshot],
      phase: "running",
    });
    expect(
      steps(
        toggle,
        { choice: shortcuts, kind: "close" },
        { kind: "closed" },
        {
          kind: "ran",
        }
      )
    ).toBe(PALETTE_CLOSED);
    expect(steps(toggle, dismiss, { kind: "closed" })).toBe(PALETTE_CLOSED);
  });

  it("queues a command pressed while what it held runs, and opens again after it when asked", () => {
    const gone = steps(
      toggle,
      { choice: shortcuts, kind: "close" },
      { kind: "closed" }
    );

    expect(
      paletteStep(gone, { choice: screenshot, kind: "hold" })
    ).toStrictEqual({ held: [shortcuts, screenshot], phase: "running" });
    expect(paletteStep(gone, toggle)).toStrictEqual({
      held: [shortcuts, PALETTE_REOPEN],
      phase: "running",
    });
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

  it("closes and runs nothing it held when the quit prompt comes", () => {
    const drop: PaletteEvent = { kind: "drop" };
    const chosen = steps(toggle, { choice: shortcuts, kind: "close" });

    expect(steps(toggle, drop)).toStrictEqual({
      held: [],
      origin,
      phase: "closing",
    });
    expect(held(paletteStep(chosen, drop))).toStrictEqual([]);
    expect(paletteStep(paletteStep(chosen, { kind: "closed" }), drop)).toBe(
      PALETTE_CLOSED
    );
    expect(paletteStep(PALETTE_CLOSED, drop)).toBe(PALETTE_CLOSED);
  });
});
