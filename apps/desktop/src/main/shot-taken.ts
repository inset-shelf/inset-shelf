import path from "node:path";

/** How long after it was taken a screenshot still shows the window it was taken in, in front. */
export const FRESH_SHOT_MS = 3000;

// macOS names a screenshot file after when it was taken, as "Screenshot 2026-12-05 at 19.21.03.png", in any language.
const MAC_TAKEN =
  /(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})\D+(?<hour>\d{1,2})\.(?<minute>\d{2})\.(?<second>\d{2})/u;

/** When macOS took the screenshot saved as `file`, read from its name; null when the name doesn't say. */
export const macShotTaken = (file: string): number | null => {
  const found = MAC_TAKEN.exec(path.basename(file))?.groups;

  if (found === undefined) {
    return null;
  }

  const taken = new Date(
    Number(found.year),
    Number(found.month) - 1,
    Number(found.day),
    Number(found.hour),
    Number(found.minute),
    Number(found.second)
  ).getTime();

  return Number.isNaN(taken) ? null : taken;
};

/**
 * Whether the window in front now is the one the screenshot was taken in. A
 * screenshot from the clipboard, and on Windows one saved to a file, comes at
 * once. On macOS the floating thumbnail holds the file back for some seconds,
 * while the user may move to another app: only a file whose name says it was
 * taken just now counts.
 */
export const shotFromFront = (
  file: string | null,
  now: number,
  platform: NodeJS.Platform
): boolean => {
  if (file === null || platform !== "darwin") {
    return true;
  }

  const taken = macShotTaken(file);

  // The name tells the time to the second.
  return taken !== null && now - taken <= FRESH_SHOT_MS + 1000;
};
