import { describe, expect, it } from "vite-plus/test";

import { settleNote } from "./settle-note";
import type { NoteState } from "./settle-note";

const note = (over: Partial<NoteState> = {}): NoteState => ({
  attachments: [],
  details: "{}",
  noteSection: "null",
  text: "Original caption",
  ...over,
});

describe(settleNote, () => {
  it("clears everything when nothing changed during the save", () => {
    expect(
      settleNote(note({ attachments: ["a"] }), note({ attachments: ["a"] }))
    ).toStrictEqual({
      clearDetails: true,
      clearSection: true,
      savedAttachments: ["a"],
      text: "",
    });
  });

  it("keeps words that changed during the save whole, added to or replaced", () => {
    const added = settleNote(
      note(),
      note({ text: "Original caption\nSecond note" })
    );

    const replaced = settleNote(
      note({ text: "Call Pat" }),
      note({ text: "Call Pat about the invoice" })
    );

    expect(added.text).toBeNull();
    expect(replaced.text).toBeNull();
  });

  it("keeps details and a section that changed while it saved", () => {
    const result = settleNote(
      note(),
      note({
        details: '{"due":"2026-12-03"}',
        noteSection: '{"newSection":"Ideas"}',
      })
    );

    expect(result.clearDetails).toBeFalsy();
    expect(result.clearSection).toBeFalsy();
  });

  it("always names the pictures that were saved", () => {
    const result = settleNote(
      note({ attachments: ["a", "b"] }),
      note({ attachments: ["a", "b", "c"], text: "Original caption" })
    );

    expect(result.savedAttachments).toStrictEqual(["a", "b"]);
  });
});
