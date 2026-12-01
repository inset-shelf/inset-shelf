/** Minutes, a little past the oldest Today item's 14. */
const SPAN_MINUTES = 15;

/**
 * When the Archive fixture's Today items went to the archive: 5, 9 and 14
 * minutes ago, newest first. In today's first quarter hour they shrink into
 * the time since midnight, so the Today heading is always there.
 */
export const archivedToday = (now: Date): readonly [string, string, string] => {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const scale = Math.min(
    1,
    (now.getTime() - midnight.getTime()) / (SPAN_MINUTES * 60_000)
  );

  const at = (minutes: number): string =>
    new Date(now.getTime() - minutes * 60_000 * scale).toISOString();

  return [at(5), at(9), at(14)];
};
