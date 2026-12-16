import { channelOf } from "@shared/settings";

/** Where the app reports a finished update download, to be counted anonymously. */
export const UPDATE_COUNT_URL = "https://inset-shelf.com/api/update-count";

export interface UpdateCountBody {
  readonly from: string;
  readonly to: string;
  readonly channel: "stable" | "nightly";
  readonly os: "mac" | "win";
  readonly arch: "arm64" | "x64";
}

const OS = new Map<string, UpdateCountBody["os"]>([
  ["darwin", "mac"],
  ["win32", "win"],
]);

/**
 * What the count carries: the version the app runs, the version it downloaded, that version's
 * channel and the build. Nothing identifies the install, and the site stores nothing else.
 */
export const updateCountBody = (
  from: string,
  to: string,
  platform: string,
  arch: string
): UpdateCountBody | null => {
  const os = OS.get(platform);

  if (os === undefined || (arch !== "arm64" && arch !== "x64")) {
    return null;
  }

  return { arch, channel: channelOf(to), from, os, to };
};

/** Reports one finished update download. Never throws and never waits long: counting is best effort. */
export const reportUpdateDownloaded = async (
  body: UpdateCountBody | null,
  send: typeof fetch = fetch
): Promise<void> => {
  if (body === null) {
    return;
  }

  try {
    await send(UPDATE_COUNT_URL, {
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
      method: "POST",
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Offline or blocked: the update is unaffected.
  }
};
