import { describe, expect, it } from "vite-plus/test";

import { updateFeed } from "./update-feed";

const STABLE = {
  channel: "latest",
  url: "https://github.com/levinbaenninger/inset-shelf/releases/latest/download",
};

const NIGHTLY = {
  channel: "nightly",
  url: "https://github.com/levinbaenninger/inset-shelf/releases/download/nightly",
};

describe(updateFeed, () => {
  it.each([
    { channel: "stable", feed: STABLE, version: "0.3.1" },
    { channel: "nightly", feed: NIGHTLY, version: "0.3.2-nightly.20261130.1" },
    { channel: "nightly", feed: NIGHTLY, version: "0.3.1" },
  ] as const)(
    "never offers an older version on $channel from $version",
    ({ channel, feed, version }) => {
      expect(updateFeed(channel, version)).toStrictEqual({
        ...feed,
        allowDowngrade: false,
      });
    }
  );

  it("lets a nightly build switched to stable go back to the older stable release", () => {
    expect(updateFeed("stable", "0.3.2-nightly.20261130.1")).toStrictEqual({
      ...STABLE,
      allowDowngrade: true,
    });
  });
});
