import { describe, expect, it } from "vite-plus/test";

import { feedbackBatch, isFeedbackQuery, sendFeedbackLabel } from "./feedback";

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

describe(feedbackBatch, () => {
  it("joins the notes that fit, oldest first", () => {
    expect(
      feedbackBatch(
        [note("a", " one "), note("b", "two"), note("c", "three")],
        10
      )
    ).toStrictEqual({ ids: ["a", "b"], text: "one\n\ntwo" });
  });

  it("cuts a single note that is too long", () => {
    expect(feedbackBatch([note("a", "abcdef")], 3)).toStrictEqual({
      ids: ["a"],
      text: "abc",
    });
  });

  it("sends nothing when nothing waits", () => {
    expect(feedbackBatch([])).toStrictEqual({ ids: [], text: "" });
  });
});
