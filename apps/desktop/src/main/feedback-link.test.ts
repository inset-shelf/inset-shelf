import { feedbackBatch, newFeedbackCode } from "@shared/feedback";
import { describe, expect, it } from "vite-plus/test";

import {
  FEEDBACK_URL_LIMIT,
  feedbackUrl,
  fitsFeedbackUrl,
} from "./feedback-link";

describe(feedbackUrl, () => {
  it("fills in the version, the OS and the channel", () => {
    expect(
      feedbackUrl({
        channel: "nightly",
        platform: "darwin",
        systemVersion: "15.2",
        version: "0.5.0-nightly.20261205.1",
      })
    ).toBe(
      "https://inset-shelf.levexis.workers.dev/feedback?v=0.5.0-nightly.20261205.1&os=macOS+15.2&channel=nightly"
    );
  });

  it("puts the feedback notes after #, where no server sees them", () => {
    const url = new URL(
      feedbackUrl({
        channel: "stable",
        notes: "Slow capture\n\nLove it",
        platform: "darwin",
        systemVersion: "15.2",
        version: "0.5.0",
      })
    );

    expect(url.searchParams.has("notes")).toBeFalsy();
    expect(new URLSearchParams(url.hash.slice(1)).get("notes")).toBe(
      "Slow capture\n\nLove it"
    );
    expect(
      new URL(
        feedbackUrl({
          channel: "stable",
          notes: "",
          platform: "darwin",
          systemVersion: "15.2",
          version: "0.5.0",
        })
      ).hash
    ).toBe("");
  });

  it("puts the codes after # too, never in the query", () => {
    const url = new URL(
      feedbackUrl({
        channel: "stable",
        codes: ["FB-7K3Q9M", "FB-X2C4VB"],
        notes: "Slow capture\n\nLove it",
        platform: "darwin",
        systemVersion: "15.2",
        version: "0.5.0",
      })
    );

    expect(url.search).not.toContain("FB-");
    expect(new URLSearchParams(url.hash.slice(1)).get("codes")).toBe(
      "FB-7K3Q9M,FB-X2C4VB"
    );
  });

  it("fits a full batch of short notes and their codes in the link", () => {
    const context = {
      channel: "nightly",
      platform: "win32",
      systemVersion: "10.0.26100",
      version: "0.5.0-nightly.20261205.1",
    } as const;

    const pending = Array.from({ length: 300 }, (_, index) => ({
      code: newFeedbackCode(),
      createdAt: "2026-12-05T15:00:00.000Z",
      id: String(index),
      text: "ok",
    }));

    const batch = feedbackBatch(pending, fitsFeedbackUrl(context));

    const url = feedbackUrl({
      ...context,
      codes: batch.codes,
      notes: batch.text,
    });

    expect(batch.codes.length).toBeGreaterThan(10);
    expect(batch.codes).toHaveLength(batch.ids.length);
    expect(url.length).toBeLessThanOrEqual(FEEDBACK_URL_LIMIT);
    expect(
      feedbackUrl({
        ...context,
        codes: [...batch.codes, "FB-7K3Q9M"],
        notes: `${batch.text}\n\nok`,
      }).length
    ).toBeGreaterThan(FEEDBACK_URL_LIMIT);
  });

  it("keeps the link short enough for Windows", () => {
    const fits = fitsFeedbackUrl({
      channel: "stable",
      platform: "win32",
      systemVersion: "10.0.26100",
      version: "0.5.0",
    });

    expect([
      fits("short", ["FB-7K3Q9M"]),
      fits("ä".repeat(400), ["FB-7K3Q9M"]),
      fits("x".repeat(2000), []),
    ]).toStrictEqual([true, false, false]);
  });

  it("names Windows", () => {
    expect(
      new URL(
        feedbackUrl({
          channel: "stable",
          platform: "win32",
          systemVersion: "10.0.26100",
          version: "0.5.0",
        })
      ).searchParams.get("os")
    ).toBe("Windows 10.0.26100");
  });
});
