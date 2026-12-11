import { describe, expect, it } from "vite-plus/test";

import { rect } from "./geometry";
import {
  AFTER_HOVER_MS,
  INITIAL_PILL,
  NOTICE_MS,
  RECALL_MS,
  stepPill,
} from "./pill";
import type { PillEffect, PillEvent, PillState } from "./pill";
import { placeOf } from "./recall";
import { ItemIdSchema } from "./shelf";

const ITEM = ItemIdSchema.parse("00000000-0000-4000-8000-000000000001");

/** What main says once a capture made while the shelf was hidden is on disk. */
const CAPTURED: PillEvent = {
  item: ITEM,
  title: "Saved to Inbox",
  tone: "done",
  type: "notified",
};

/** Runs the events from the start and gives the last state and every effect, in order. */
const run = (events: readonly PillEvent[], from: PillState = INITIAL_PILL) => {
  let state = from;
  const effects: PillEffect[] = [];

  for (const event of events) {
    const step = stepPill(state, event);

    ({ state } = step);
    effects.push(...step.effects);
  }

  return { effects, state };
};

const types = (effects: readonly PillEffect[]): readonly string[] =>
  effects.map((effect) => effect.type);

describe("the capture notice", () => {
  it("shows beside the pointer, lets clicks through and hides after its time", () => {
    const { effects, state } = run([CAPTURED]);

    expect(effects).toStrictEqual([
      { take: false, type: "clicks" },
      {
        at: "pointer",
        type: "show",
        view: {
          kind: "notice",
          seq: 1,
          title: "Saved to Inbox",
          tone: "done",
        },
      },
      { ms: NOTICE_MS, seq: 1, type: "timer" },
    ]);
    expect(
      types(stepPill(state, { seq: 1, type: "timeout" }).effects)
    ).toContain("hide");
  });

  it("stays as long as a receipt asks", () => {
    const { effects } = run([{ ...CAPTURED, ms: 4000 }]);

    expect(effects.at(-1)).toStrictEqual({ ms: 4000, seq: 1, type: "timer" });
  });

  it("says a receipt ended only once it leaves the screen, holding it while the pointer is on it", () => {
    const receipt: PillEvent = {
      ...CAPTURED,
      hint: "⇧ Add note",
      ms: 3500,
      receipt: 7,
    };

    const held = run([receipt, { on: true, type: "hover" }]);

    // Past its time, still under the pointer: the receipt and its key are still on offer.
    expect(types(held.effects)).not.toContain("receiptEnded");

    const left = run([{ on: false, type: "hover" }], held.state);

    expect(types(left.effects)).not.toContain("receiptEnded");

    const gone = run([{ seq: 1, type: "timeout" }], left.state);

    expect(gone.effects).toContainEqual({ receipt: 7, type: "receiptEnded" });
  });

  it.each([
    ["a newer notice", { title: "Copied", tone: "done", type: "notified" }],
    ["the shelf showing", { type: "shelfShown" }],
    ["a click on it", { seq: 1, type: "opened" }],
  ] as const)("says a receipt ended when %s takes its place", (_, event) => {
    const { effects } = run([{ ...CAPTURED, receipt: 7 }, event]);

    expect(
      effects.filter((effect) => effect.type === "receiptEnded")
    ).toStrictEqual([{ receipt: 7, type: "receiptEnded" }]);
  });

  it("says nothing ended for a plain notice", () => {
    const { effects } = run([CAPTURED, { seq: 1, type: "timeout" }]);

    expect(types(effects)).not.toContain("receiptEnded");
  });

  it("shows a receipt's quiet hint after its title", () => {
    const { effects } = run([{ ...CAPTURED, hint: "⇧ ⇧ add a note" }]);

    expect(effects).toContainEqual({
      at: "pointer",
      type: "show",
      view: {
        hint: "⇧ ⇧ add a note",
        kind: "notice",
        seq: 1,
        title: "Saved to Inbox",
        tone: "done",
      },
    });
  });

  it("stays while the pointer is on it, takes its click, and hides soon after the pointer leaves", () => {
    const on = run([CAPTURED, { on: true, type: "hover" }]);

    expect(on.effects.slice(-2)).toStrictEqual([
      { type: "stopTimer" },
      { take: true, type: "clicks" },
    ]);

    const off = run([{ on: false, type: "hover" }], on.state);

    expect(off.effects).toStrictEqual([
      { take: false, type: "clicks" },
      { ms: AFTER_HOVER_MS, seq: 1, type: "timer" },
    ]);
  });

  it("opens the shelf at its item on a click, once", () => {
    const { effects } = run([
      CAPTURED,
      { seq: 1, type: "opened" },
      { seq: 1, type: "opened" },
    ]);

    expect(
      effects.filter((effect) => effect.type === "openShelf")
    ).toStrictEqual([{ item: ITEM, type: "openShelf" }]);
  });

  it("opens the shelf at nothing from a plain notice", () => {
    const { effects } = run([
      { title: "Copied", tone: "done", type: "notified" },
      { seq: 1, type: "opened" },
    ]);

    expect(effects.at(-1)).toStrictEqual({ item: null, type: "openShelf" });
  });

  it("ignores a late click or timer meant for a notice a newer one replaced", () => {
    const { effects, state } = run([
      CAPTURED,
      { title: "Copied", tone: "done", type: "notified" },
      { seq: 1, type: "opened" },
      { seq: 1, type: "timeout" },
    ]);

    expect(types(effects)).not.toContain("openShelf");
    expect(types(effects)).not.toContain("hide");
    expect(state.shown.kind).toBe("notice");
  });

  it("ignores the pointer while nothing shows", () => {
    expect(run([{ on: true, type: "hover" }]).effects).toStrictEqual([]);
  });

  it("hides when the shelf shows", () => {
    const { state, effects } = run([CAPTURED, { type: "shelfShown" }]);

    expect(state.shown.kind).toBe("hidden");
    expect(types(effects)).toContain("hide");
  });

  it("draws a failure in its own tone", () => {
    const { effects } = run([
      { title: "Couldn't copy", tone: "failed", type: "notified" },
    ]);

    expect(effects[1]).toMatchObject({
      view: { tone: "failed" },
    });
  });
});

const PLACE = placeOf({
  app: "Safari",
  title: null,
  url: "https://github.com/acme/app/pull/12",
});

if (PLACE === null) {
  throw new Error("a pull request is a place");
}

const FRONT = rect<"screen">(100, 100, 800, 600);

const RECALLED: PillEvent = {
  ids: [ITEM],
  label: "GitHub · acme/app #12",
  place: PLACE,
  type: "recalled",
  window: FRONT,
};

describe("the recall pill", () => {
  it("shows in the front window's corner, without the keyboard, for a while", () => {
    const { effects } = run([RECALLED]);

    expect(effects).toStrictEqual([
      { take: false, type: "clicks" },
      {
        at: "window",
        type: "show",
        view: {
          count: 1,
          kind: "recall",
          label: "GitHub · acme/app #12",
          seq: 1,
        },
        window: FRONT,
      },
      { ms: RECALL_MS, seq: 1, type: "timer" },
    ]);
  });

  it("never replaces a notice", () => {
    expect(run([CAPTURED, RECALLED]).state.shown.kind).toBe("notice");
  });

  it("gives way to a capture, which counts as ignored", () => {
    const { effects, state } = run([RECALLED, CAPTURED]);

    expect(effects.slice(3)[0]).toStrictEqual({
      how: "ignored",
      place: PLACE,
      type: "recallEnded",
    });
    expect(state.shown.kind).toBe("notice");
  });

  it.each([
    ["a key down", { type: "keyDown" }, "ignored"],
    ["its time running out", { seq: 1, type: "timeout" }, "ignored"],
    ["the shelf showing", { type: "shelfShown" }, "ignored"],
    ["its close button", { seq: 1, type: "dismissed" }, "dismissed"],
  ] as const)("hides on %s, which ends it as %s", (_, event, how) => {
    const { effects, state } = run([RECALLED, event]);

    expect(effects.slice(3)).toStrictEqual([
      { type: "hide" },
      { type: "stopTimer" },
      { how, place: PLACE, type: "recallEnded" },
    ]);
    expect(state.shown.kind).toBe("hidden");
  });

  it("opens the shelf at the place it was shown for, filtered to its items, on a click", () => {
    // The click makes the pill, or nothing, the window in front: the place comes from the pill, not from reading the front again.
    const { effects } = run([RECALLED, { seq: 1, type: "opened" }]);

    expect(effects.slice(3)).toStrictEqual([
      { type: "hide" },
      { type: "stopTimer" },
      { how: "opened", place: PLACE, type: "recallEnded" },
      {
        ids: [ITEM],
        label: "GitHub · acme/app #12",
        type: "openRecall",
        window: FRONT,
      },
    ]);
  });

  it("stays while the pointer is on it", () => {
    const { effects } = run([RECALLED, { on: true, type: "hover" }]);

    expect(effects.slice(3)).toStrictEqual([
      { type: "stopTimer" },
      { take: true, type: "clicks" },
    ]);
  });

  it("ignores keys while a capture notice shows", () => {
    expect(run([CAPTURED, { type: "keyDown" }]).state.shown.kind).toBe(
      "notice"
    );
  });
});
