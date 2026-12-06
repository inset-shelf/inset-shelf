import path from "node:path";

/** How long after it was taken a screenshot still shows the window it was taken in, in front. */
export const FRESH_SHOT_MS = 3000;

/** The name tells the time to the second, and the clocks may differ by a little. */
const SLACK_MS = 1000;

// macOS names a screenshot file after when it was taken, as "Screenshot 2026-12-05 at 19.21.03.png" or
// "… at 7.21.03 PM.png", in any language. The day period's word differs by language, so it isn't read.
const MAC_TAKEN =
  /(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})\D+(?<hour>\d{1,2})\.(?<minute>\d{2})\.(?<second>\d{2})/u;

/**
 * When macOS may have taken the screenshot saved as `file`, read from its
 * name: one time for a 24-hour name, and for an hour that a 12-hour name
 * could also mean, its morning and its afternoon reading. Empty when the
 * name doesn't say.
 */
export const macShotTimes = (file: string): readonly number[] => {
  const found = MAC_TAKEN.exec(path.basename(file))?.groups;

  if (found === undefined) {
    return [];
  }

  const hour = Number(found.hour);

  const at = (h: number): number =>
    new Date(
      Number(found.year),
      Number(found.month) - 1,
      Number(found.day),
      h,
      Number(found.minute),
      Number(found.second)
    ).getTime();

  // "12" in a 12-hour name is noon or midnight; 1 to 11 is morning or afternoon.
  const hours = hour > 12 ? [hour] : [hour % 12, (hour % 12) + 12];

  return hours.map(at).filter((time) => !Number.isNaN(time));
};

/**
 * Whether the window in front now is the one the screenshot was taken in. A
 * screenshot from the clipboard, and on Windows one saved to a file, comes at
 * once. On macOS the floating thumbnail holds the file back for some seconds,
 * while the user may move to another app: only a file whose name says it was
 * taken just now counts. A 12-hour name's two readings are half a day apart,
 * so at most one of them can be that recent.
 */
export const shotFromFront = (
  file: string | null,
  now: number,
  platform: NodeJS.Platform
): boolean => {
  if (file === null || platform !== "darwin") {
    return true;
  }

  return macShotTimes(file).some((taken) => {
    const age = now - taken;

    return age >= -SLACK_MS && age <= FRESH_SHOT_MS + SLACK_MS;
  });
};
