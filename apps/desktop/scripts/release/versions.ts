/** A stable release version, `X.Y.Z`, as numbers. */
type Stable = readonly [major: number, minor: number, patch: number];

const STABLE = /^v?(?<major>\d+)\.(?<minor>\d+)\.(?<patch>\d+)$/u;

/** `X.Y.Z` or `vX.Y.Z`; anything else, a nightly included, is not stable. */
const parseStable = (text: string): Stable | undefined => {
  const groups = STABLE.exec(text)?.groups;

  return groups === undefined
    ? undefined
    : [Number(groups.major), Number(groups.minor), Number(groups.patch)];
};

const compareStable = (a: Stable, b: Stable): number =>
  a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** A stable release's tag name, `vX.Y.Z`. */
export const isStableTag = (tag: string): boolean =>
  tag.startsWith("v") && parseStable(tag) !== undefined;

/** The highest stable release among `tags`, if there is one. */
const highestStable = (tags: readonly string[]): Stable | undefined =>
  tags
    .flatMap((tag) => {
      const stable = isStableTag(tag) ? parseStable(tag) : undefined;

      return stable === undefined ? [] : [stable];
    })
    .toSorted(compareStable)
    .at(-1);

const parseVersion = (version: string): Stable => {
  const stable = parseStable(version);

  if (stable === undefined || version.startsWith("v")) {
    throw new Error(`package.json's version ${version} is not X.Y.Z`);
  }

  return stable;
};

/**
 * Why a push to main that sets package.json's `version` releases nothing, or
 * undefined when it releases that version. `before` is the version the push
 * started from, so a push that changes package.json without bumping it, as a
 * dependency update does, never releases. `tags` are the published releases'.
 */
export const stableSkipReason = ({
  before,
  tags,
  version,
}: {
  readonly before?: string;
  readonly tags: readonly string[];
  readonly version: string;
}): string | undefined => {
  const own = parseVersion(version);

  if (before === version) {
    return `The version stayed ${version}.`;
  }

  if (tags.includes(`v${version}`)) {
    return `v${version} is already published.`;
  }

  const highest = highestStable(tags);

  if (highest !== undefined && compareStable(own, highest) <= 0) {
    return `${version} isn't above the newest stable release, v${highest.join(".")}.`;
  }

  // A failed release leaves its version on main unpublished, so a lower one could
  // still pass the check above.
  const previous = before === undefined ? undefined : parseStable(before);

  if (previous !== undefined && compareStable(own, previous) < 0) {
    return `${version} is below ${before}, the version before this push.`;
  }

  return undefined;
};

const yyyymmdd = (date: Date): string =>
  date.toISOString().slice(0, 10).replaceAll("-", "");

/**
 * The version of a nightly build: `X.Y.Z-nightly.YYYYMMDD.N`, with the date in
 * UTC and N the workflow's run number. `X.Y.Z` is the package's version while
 * it is above every stable tag, and otherwise the next patch of the highest
 * one, so the next stable release always sorts above its nightlies.
 */
export const nightlyVersion = ({
  date,
  packageVersion,
  run,
  tags,
}: {
  readonly date: Date;
  readonly packageVersion: string;
  readonly run: number;
  readonly tags: readonly string[];
}): string => {
  const own = parseVersion(packageVersion);
  const highest = highestStable(tags);

  const base: Stable =
    highest === undefined || compareStable(own, highest) > 0
      ? own
      : [highest[0], highest[1], highest[2] + 1];

  return `${base.join(".")}-nightly.${yyyymmdd(date)}.${run}`;
};

const NIGHTLY_TAG =
  /^v(?<major>\d+)\.(?<minor>\d+)\.(?<patch>\d+)-nightly\.(?<date>\d+)\.(?<run>\d+)$/u;

/**
 * A release tag's place in the order: `X.Y.Z`, then 1 for a stable release or
 * 0 and the date and run for a nightly, so a stable release sorts above its own
 * nightlies, as SemVer puts them.
 */
const releaseOrder = (tag: string): readonly number[] | undefined => {
  const stable = isStableTag(tag) ? parseStable(tag) : undefined;

  if (stable !== undefined) {
    return [...stable, 1, 0, 0];
  }

  const nightly = NIGHTLY_TAG.exec(tag)?.groups;

  return nightly === undefined
    ? undefined
    : [
        nightly.major,
        nightly.minor,
        nightly.patch,
        0,
        nightly.date,
        nightly.run,
      ].map(Number);
};

/** A release's tag, `vX.Y.Z` or `vX.Y.Z-nightly.YYYYMMDD.N`, and not the `nightly` feed's or another. */
export const isReleaseTag = (tag: string): boolean =>
  releaseOrder(tag) !== undefined;

const compareOrder = (a: readonly number[], b: readonly number[]): number => {
  for (const [at, each] of a.entries()) {
    const diff = each - (b[at] ?? 0);

    if (diff !== 0) {
      return diff;
    }
  }

  return 0;
};

/**
 * The highest release of either channel among `tags`, skipping any tag that is
 * not `vX.Y.Z` or `vX.Y.Z-nightly.YYYYMMDD.N`, such as the `nightly` feed's.
 * The release workflow's nightly-feed and publish jobs sort their sed keys the same way.
 */
export const newestRelease = (tags: readonly string[]): string | undefined =>
  tags
    .flatMap((tag) => {
      const order = releaseOrder(tag);

      return order === undefined ? [] : [{ order, tag }];
    })
    .toSorted((a, b) => compareOrder(a.order, b.order))
    .at(-1)?.tag;
