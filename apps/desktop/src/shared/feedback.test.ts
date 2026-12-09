import { describe, expect, it } from "vite-plus/test";

import {
  feedbackBatch,
  FeedbackFileSchema,
  MAX_SENT_CODES,
  newFeedbackCode,
  NO_BATCH,
  sendFeedbackLabel,
} from "./feedback";
import type { BatchNote } from "./feedback";

const note = (id: string, text: string) => ({
  code: `FB-${id.toUpperCase().repeat(4)}`,
  createdAt: "2026-12-05T15:00:00.000Z",
  id,
  text,
});

describe(sendFeedbackLabel, () => {
  it("counts the notes an earlier version saved that are still waiting", () => {
    expect([sendFeedbackLabel(0), sendFeedbackLabel(4)]).toStrictEqual([
      "Send Feedback…",
      "Send Feedback… (4)",
    ]);
  });
});

/** The notes' text, joined, stays within `limit` characters. */
const upTo =
  (limit: number) =>
  (notes: readonly BatchNote[]): boolean =>
    notes.map((each) => each.text).join("").length <= limit;

/** Each note's text and code, joined, stays within 15 characters. */
const withCodes = (notes: readonly BatchNote[]): boolean =>
  notes.map((each) => `${each.text}${each.code}`).join("").length <= 15;

describe(newFeedbackCode, () => {
  it("makes a new code the feedback page accepts, without look-alike characters", () => {
    const codes = Array.from({ length: 200 }, newFeedbackCode);

    expect(
      codes.every((code) => /^FB-[2-9A-HJ-NP-Z]{6}$/u.test(code))
    ).toBeTruthy();
    expect(new Set(codes).size).toBe(codes.length);
  });
});

describe(feedbackBatch, () => {
  it("takes the notes that fit, oldest first, each with its own code", () => {
    expect(
      feedbackBatch(
        [note("a", " one "), note("b", "two"), note("c", "three")],
        upTo(6)
      )
    ).toStrictEqual({
      notes: [
        { code: "FB-AAAA", id: "a", text: "one" },
        { code: "FB-BBBB", id: "b", text: "two" },
      ],
      rest: "",
    });
  });

  it("counts the codes toward what fits", () => {
    expect(
      feedbackBatch([note("a", "one"), note("b", "two")], withCodes)
    ).toStrictEqual({
      notes: [{ code: "FB-AAAA", id: "a", text: "one" }],
      rest: "",
    });
  });

  it("cuts a single note that is too long and keeps the rest under its code", () => {
    expect(feedbackBatch([note("a", "abc def")], upTo(4))).toStrictEqual({
      notes: [{ code: "FB-AAAA", id: "a", text: "abc " }],
      rest: "def",
    });
  });

  it("never cuts an emoji in half", () => {
    expect(feedbackBatch([note("a", "ab😀cd")], upTo(3))).toStrictEqual({
      notes: [{ code: "FB-AAAA", id: "a", text: "ab" }],
      rest: "😀cd",
    });
  });

  it("sends nothing when nothing waits or nothing fits", () => {
    expect([
      feedbackBatch([], upTo(10)),
      feedbackBatch([note("a", "abc")], upTo(0)),
    ]).toStrictEqual([NO_BATCH, NO_BATCH]);
  });
});

describe("feedback.json", () => {
  it("keeps only the codes of notes an earlier version sent, not their words", () => {
    expect(
      FeedbackFileSchema.parse({
        pending: [note("a", "still waiting")],
        sent: [
          { ...note("b", "sent words"), sentAt: "2026-12-06T10:00:00.000Z" },
          { code: "not a code", sentAt: "2026-12-06T10:00:00.000Z" },
        ],
      })
    ).toStrictEqual({
      codes: [{ code: "FB-BBBB", sentAt: "2026-12-06T10:00:00.000Z" }],
      pending: [note("a", "still waiting")],
    });
  });

  it("keeps each code once, and only the newest ones", () => {
    const codes = Array.from({ length: MAX_SENT_CODES + 2 }, (_, index) => ({
      code: `FB-${String(index).padStart(4, "A")}`,
      sentAt: "2026-12-09T10:00:00.000Z",
    }));

    const parsed = FeedbackFileSchema.parse({
      codes: [codes[0], ...codes],
    });

    expect(parsed.codes).toHaveLength(MAX_SENT_CODES);
    expect(parsed.codes.at(-1)).toStrictEqual(codes.at(-1));
  });

  it("starts empty from anything else", () => {
    expect(FeedbackFileSchema.parse({ codes: 3, pending: "x" })).toStrictEqual({
      codes: [],
      pending: [],
    });
  });
});
