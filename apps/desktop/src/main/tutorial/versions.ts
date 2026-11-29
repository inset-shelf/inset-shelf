import type { ReleaseNotes } from "@shared/tutorial";

/** A plain x.y.z as numbers; a pre-release or build tag after it is left out. */
const parts = (version: string): readonly number[] => {
  const [plain = ""] = version.replace(/^v/u, "").split(/[-+]/u);

  return plain.split(".").map((each) => Math.trunc(Number(each)) || 0);
};

/** Negative when a is older than b, positive when newer, 0 for the same release. */
export const compareVersions = (a: string, b: string): number => {
  const left = parts(a);
  const right = parts(b);

  for (let at = 0; at < Math.max(left.length, right.length); at += 1) {
    const diff = (left[at] ?? 0) - (right[at] ?? 0);

    if (diff !== 0) {
      return diff;
    }
  }

  return 0;
};

/** The releases after `since`, up to and with `current`, newest first. */
export const releasesBetween = (
  releases: readonly ReleaseNotes[],
  since: string,
  current: string
): readonly ReleaseNotes[] =>
  releases
    .filter(
      (each) =>
        compareVersions(each.version, since) > 0 &&
        compareVersions(each.version, current) <= 0
    )
    .toSorted((a, b) => compareVersions(b.version, a.version));

/**
 * The newest release before `current`, or 0.0.0 without one: where What's
 * new starts when only `current` is to show.
 */
export const releaseBefore = (
  releases: readonly ReleaseNotes[],
  current: string
): string =>
  releases
    .flatMap((each) =>
      compareVersions(each.version, current) < 0 ? [each.version] : []
    )
    .toSorted((a, b) => compareVersions(b, a))[0] ?? "0.0.0";
