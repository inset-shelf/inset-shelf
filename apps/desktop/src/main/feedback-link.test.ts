import { describe, expect, it } from "vite-plus/test";

import { feedbackUrl, fitsFeedbackUrl } from "./feedback-link";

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

  it("keeps the link short enough for Windows", () => {
    const fits = fitsFeedbackUrl({
      channel: "stable",
      platform: "win32",
      systemVersion: "10.0.26100",
      version: "0.5.0",
    });

    expect([
      fits("short"),
      fits("ä".repeat(400)),
      fits("x".repeat(2000)),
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
