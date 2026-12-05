import { describe, expect, it } from "vite-plus/test";

import { feedbackUrl } from "./feedback-link";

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

  it("adds the feedback notes when there are some", () => {
    const url = new URL(
      feedbackUrl({
        channel: "stable",
        notes: "Slow capture\n\nLove it",
        platform: "darwin",
        systemVersion: "15.2",
        version: "0.5.0",
      })
    );

    expect(url.searchParams.get("notes")).toBe("Slow capture\n\nLove it");
    expect(
      new URL(
        feedbackUrl({
          channel: "stable",
          notes: "",
          platform: "darwin",
          systemVersion: "15.2",
          version: "0.5.0",
        })
      ).searchParams.has("notes")
    ).toBeFalsy();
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
