import { channelOf } from "@shared/settings";
import type { Settings, UpdateChannel } from "@shared/settings";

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

/**
 * The channel to save as the user's when they download `found`. A nightly build with none saved
 * follows nightly because of its version, so taking a stable release from the nightly feed would
 * otherwise move it to stable: it saves nightly first.
 */
export const channelToKeep = (
  settings: Pick<Settings, "updateChannel">,
  running: string,
  found: string
): UpdateChannel | null =>
  settings.updateChannel === null &&
  channelOf(running) === "nightly" &&
  channelOf(found) === "stable"
    ? "nightly"
    : null;
