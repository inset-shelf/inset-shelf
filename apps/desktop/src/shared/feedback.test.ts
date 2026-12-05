import { describe, expect, it } from "vite-plus/test";

import {
  feedbackBatch,
  isFeedbackQuery,
  NO_BATCH,
  sendFeedbackLabel,
} from "./feedback";

const note = (id: string, text: string) => ({
  createdAt: "2026-12-05T15:00:00.000Z",
  id,
  text,
});

describe(isFeedbackQuery, () => {
  it("matches what is on its way to feedback", () => {
    expect(["f", "Fe", "feedb", "FEEDBACK"].map(isFeedbackQuery)).toStrictEqual(
      [true, true, true, true]
    );
  });

  it("leaves other words, an empty #, spaces and longer words alone", () => {
    expect(
      ["", "work", "feedbacks", "fe edback", "feedback "].map(isFeedbackQuery)
    ).toStrictEqual([false, false, false, false, true]);
  });
});

describe(sendFeedbackLabel, () => {
  it("counts the notes waiting to go", () => {
    expect([sendFeedbackLabel(0), sendFeedbackLabel(4)]).toStrictEqual([
      "Send Feedback…",
      "Send Feedback… (4)",
    ]);
  });
});

const upTo =
  (limit: number) =>
  (text: string): boolean =>
    text.length <= limit;

describe(feedbackBatch, () => {
  it("joins the notes that fit, oldest first", () => {
    expect(
      feedbackBatch(
        [note("a", " one "), note("b", "two"), note("c", "three")],
        upTo(10)
      )
    ).toStrictEqual({ ids: ["a", "b"], rest: "", text: "one\n\ntwo" });
  });

  it("cuts a single note that is too long and keeps the rest", () => {
    expect(feedbackBatch([note("a", "abc def")], upTo(4))).toStrictEqual({
      ids: ["a"],
      rest: "def",
      text: "abc ",
    });
  });

  it("never cuts an emoji in half", () => {
    expect(feedbackBatch([note("a", "ab😀cd")], upTo(3))).toStrictEqual({
      ids: ["a"],
      rest: "😀cd",
      text: "ab",
    });
  });

  it("sends nothing when nothing waits or nothing fits", () => {
    expect([
      feedbackBatch([], upTo(10)),
      feedbackBatch([note("a", "abc")], upTo(0)),
    ]).toStrictEqual([NO_BATCH, NO_BATCH]);
  });
});
