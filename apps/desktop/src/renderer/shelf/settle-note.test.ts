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

  it("keeps words typed after the saved ones, without the saved ones", () => {
    const result = settleNote(
      note(),
      note({ text: "Original caption\nSecond note" })
    );

    expect(result.text).toBe("Second note");
  });

  it("leaves words that no longer start with the saved ones alone", () => {
    const result = settleNote(note(), note({ text: "Something else" }));

    expect(result.text).toBeNull();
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
