import { describe, expect, it } from "vite-plus/test";

import { countNoteSteps, splitNoteSteps } from "./note-steps";
import { STEP_TEXT_MAX } from "./shelf";

describe(splitNoteSteps, () => {
  it("takes boxes and bullets out as steps, keeping the rest of the note", () => {
    expect(
      splitNoteSteps("Trip\n\n- [ ] pack\n- [x] book\n- call mum\n\nmore", {
        bullets: true,
      })
    ).toStrictEqual({
      steps: [
        { done: false, text: "pack" },
        { done: true, text: "book" },
        { done: false, text: "call mum" },
      ],
      text: "Trip\n\nmore",
    });
  });

  it("reads the note field's escaped box and an upper-case X", () => {
    expect(
      splitNoteSteps(`${String.raw`- \[ ] a`}\n${String.raw`- \[X] b\_c`}`, {
        bullets: true,
      }).steps
    ).toStrictEqual([
      { done: false, text: "a" },
      { done: true, text: "b_c" },
    ]);
  });

  it("keeps plain bullets as note text when bullets are off", () => {
    expect(
      splitNoteSteps("- keep\n- [ ] step", { bullets: false })
    ).toStrictEqual({ steps: [{ done: false, text: "step" }], text: "- keep" });
  });

  it("leaves fenced code, nested and other lists alone", () => {
    const note = [
      "```",
      "- [ ] code",
      "```",
      "~~~~",
      "- in tilde",
      "~~~",
      "- still code",
      "~~~~",
      "- parent",
      "  - child",
      "* star",
      "1. one",
      "> - quoted",
      "-",
      "- [ ]",
    ].join("\n");

    expect(splitNoteSteps(note, { bullets: true })).toStrictEqual({
      steps: [],
      text: note,
    });
  });

  it("keeps lines that would not fit a step, or go past the room left", () => {
    const long = `- ${"x".repeat(STEP_TEXT_MAX + 1)}`;

    expect(
      splitNoteSteps(`${long}\n- a\n- b`, { bullets: true, room: 1 })
    ).toStrictEqual({
      steps: [{ done: false, text: "a" }],
      text: `${long}\n- b`,
    });
  });
});

describe(countNoteSteps, () => {
  it("counts boxes and plain bullets apart", () => {
    expect(countNoteSteps("- [ ] a\n- b\n- c\ntext")).toStrictEqual({
      boxes: 1,
      bullets: 2,
    });
  });
});

describe("splitNoteSteps keeping what is not a step", () => {
  it("keeps blank lines inside fenced code exactly", () => {
    const code = "```\na\n\n\nb\n```";

    expect(
      splitNoteSteps(`${code}\n\n- [ ] x\n\nafter`, { bullets: true })
    ).toStrictEqual({
      steps: [{ done: false, text: "x" }],
      text: `${code}\n\nafter`,
    });
  });

  it("keeps a code span's backslashes while taking escapes off elsewhere", () => {
    expect(
      splitNoteSteps("- run \\_ `\\.` now", { bullets: true }).steps
    ).toStrictEqual([{ done: false, text: "run _ `\\.` now" }]);
  });
});
