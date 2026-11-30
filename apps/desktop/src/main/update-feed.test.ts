import { describe, expect, it } from "vite-plus/test";

import { channelToKeep, updateFeed } from "./update-feed";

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

describe(channelToKeep, () => {
  it("keeps a nightly build on nightly when it downloads a stable release from that feed", () => {
    expect(
      channelToKeep(
        { updateChannel: null },
        "0.3.2-nightly.20261130.1",
        "0.3.2"
      )
    ).toBe("nightly");
  });

  it.each([
    {
      case: "a nightly found by a nightly build",
      found: "0.3.3-nightly.20261201.1",
      running: "0.3.2-nightly.20261130.1",
      saved: null,
    },
    {
      case: "a stable found by a stable build",
      found: "0.3.2",
      running: "0.3.1",
      saved: null,
    },
    {
      case: "a channel the user chose",
      found: "0.3.1",
      running: "0.3.2-nightly.20261130.1",
      saved: "stable",
    },
  ] as const)("saves nothing for $case", ({ found, running, saved }) => {
    expect(channelToKeep({ updateChannel: saved }, running, found)).toBeNull();
  });
});
