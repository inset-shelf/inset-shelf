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

/** A stable `vX.Y.Z` tag name: the only tags a person pushes. */
export const isStableTag = (tag: string): boolean =>
  tag.startsWith("v") && parseStable(tag) !== undefined;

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
  const own = parseStable(packageVersion);

  if (own === undefined) {
    throw new Error(`package.json's version ${packageVersion} is not X.Y.Z`);
  }

  const highest = tags
    .flatMap((tag) => {
      const stable = isStableTag(tag) ? parseStable(tag) : undefined;

      return stable === undefined ? [] : [stable];
    })
    .toSorted(compareStable)
    .at(-1);

  const base: Stable =
    highest === undefined || compareStable(own, highest) > 0
      ? own
      : [highest[0], highest[1], highest[2] + 1];

  return `${base.join(".")}-nightly.${yyyymmdd(date)}.${run}`;
};
