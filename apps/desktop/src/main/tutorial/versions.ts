import type { ReleaseNotes } from "@shared/tutorial";

interface Version {
  readonly core: readonly number[];
  /** The dot-separated pre-release identifiers, such as nightly.20261130.1; empty for a release. */
  readonly pre: readonly string[];
}

/** `x.y.z`, with an optional v, pre-release tag and build tag; the build tag is left out. */
const parse = (version: string): Version => {
  const [plain = ""] = version.replace(/^v/u, "").split("+");
  const dash = plain.indexOf("-");
  const core = dash === -1 ? plain : plain.slice(0, dash);

  return {
    core: core.split(".").map((each) => Math.trunc(Number(each)) || 0),
    pre: dash === -1 ? [] : plain.slice(dash + 1).split("."),
  };
};

const NUMERIC = /^\d+$/u;

/** SemVer's order for two pre-release identifiers: numbers by value, below any word. */
const compareIdentifiers = (a: string, b: string): number => {
  const numbers = [NUMERIC.test(a), NUMERIC.test(b)];

  if (numbers[0] === true && numbers[1] === true) {
    return Number(a) - Number(b);
  }

  if (numbers[0] !== numbers[1]) {
    return numbers[0] === true ? -1 : 1;
  }

  if (a === b) {
    return 0;
  }

  return a < b ? -1 : 1;
};

/**
 * Negative when a is older than b, positive when newer, 0 for the same version. SemVer's order:
 * a pre-release such as 0.3.2-nightly.20261130.1 comes before the 0.3.2 release.
 */
export const compareVersions = (a: string, b: string): number => {
  const left = parse(a);
  const right = parse(b);

  for (
    let at = 0;
    at < Math.max(left.core.length, right.core.length);
    at += 1
  ) {
    const diff = (left.core[at] ?? 0) - (right.core[at] ?? 0);

    if (diff !== 0) {
      return diff;
    }
  }

  if (left.pre.length === 0 || right.pre.length === 0) {
    return right.pre.length - left.pre.length;
  }

  for (let at = 0; at < Math.min(left.pre.length, right.pre.length); at += 1) {
    const diff = compareIdentifiers(left.pre[at] ?? "", right.pre[at] ?? "");

    if (diff !== 0) {
      return diff;
    }
  }

  return left.pre.length - right.pre.length;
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
