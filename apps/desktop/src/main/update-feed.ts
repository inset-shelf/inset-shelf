import { channelOf } from "@shared/settings";
import type { UpdateChannel } from "@shared/settings";

const RELEASES = "https://github.com/levinbaenninger/inset-shelf/releases";

/** Where electron-updater looks: `channel` names the file, latest-mac.yml or nightly.yml. */
export interface UpdateFeed {
  readonly url: string;
  readonly channel: "latest" | "nightly";
  /** Offer a version older than the running one. */
  readonly allowDowngrade: boolean;
}

const FEEDS = {
  nightly: { channel: "nightly", url: `${RELEASES}/download/nightly` },
  stable: { channel: "latest", url: `${RELEASES}/latest/download` },
} as const;

/**
 * The feed to check on `channel` from the build `version`. A channel never offers an older
 * version, except to a nightly build that switched to stable: the latest stable is older than
 * its nightly, and getting back to it is the point of switching.
 */
export const updateFeed = (
  channel: UpdateChannel,
  version: string
): UpdateFeed => ({
  ...FEEDS[channel],
  allowDowngrade: channel === "stable" && channelOf(version) === "nightly",
});
