/**
 * Dependency-free release notes types and helpers, shared by the desktop
 * tutorial kit (`tutorial.ts`) and the website's changelog page. Keep runtime
 * dependencies out of this file: the website installs with
 * `pnpm install --filter @inset/web...`, so `apps/desktop/node_modules` does
 * not exist during Cloudflare builds.
 */

/** One stop of a release's spotlight walk. A step whose anchor isn't on screen is skipped. */
export interface SpotlightStep {
  readonly id: string;
  readonly anchor: string;
  readonly title: string;
  readonly text: string;
}

/**
 * What kind of change it is, so the important ones stand out: something new
 * to try, something that works better, or a fix or security change most
 * people won't notice.
 */
export type ReleaseChangeKind = "feature" | "improvement" | "fix" | "security";

/** One change a release brings, as What's new lists it. */
export interface ReleaseChange {
  readonly kind: ReleaseChangeKind;
  readonly title: string;
  readonly text: string;
  /**
   * The codes of the feedback that asked for it. Each app knows only the
   * codes it sent, so the codes say nothing about who sent them.
   */
  readonly requestedBy?: readonly string[];
}

/** Who asked for a change: this person, or other people. */
export type ReleaseChangeAsk =
  | { readonly by: "you" }
  | { readonly by: "others" };

/** A change as the What's new card and the Changelog show it: who asked for it, in place of the codes. */
export interface ShownReleaseChange extends Omit<ReleaseChange, "requestedBy"> {
  readonly ask?: ReleaseChangeAsk;
}

export interface ShownRelease {
  readonly version: string;
  readonly changes: readonly ShownReleaseChange[];
}

/**
 * One release's What's new: what changed, and a short spotlight walk of the
 * new controls. Every release has one; a test holds the app's version to it.
 */
export interface ReleaseNotes {
  /** Plain x.y.z, as package.json writes it. */
  readonly version: string;
  readonly changes: readonly ReleaseChange[];
  /** The new controls, on the home page; empty when the release has none to point at. */
  readonly spotlight: readonly SpotlightStep[];
}

/**
 * The releases as a page shows them. `yours` says whether a feedback code is
 * one this person sent; without it, every change with codes was asked for by
 * others. The codes themselves stay in this process.
 */
export const showReleases = (
  releases: readonly Pick<ReleaseNotes, "version" | "changes">[],
  yours?: (code: string) => boolean
): readonly ShownRelease[] =>
  releases.map(({ changes, version }) => ({
    changes: changes.map(({ requestedBy = [], ...change }) => {
      if (yours !== undefined && requestedBy.some(yours)) {
        return { ...change, ask: { by: "you" } };
      }

      return requestedBy.length > 0
        ? { ...change, ask: { by: "others" } }
        : change;
    }),
    version,
  }));

/** The kinds in the order they are shown, with their heading; `minor` ones are shown quieter. */
export const RELEASE_CHANGE_KINDS: readonly {
  readonly kind: ReleaseChangeKind;
  readonly label: string;
  readonly minor: boolean;
}[] = [
  { kind: "feature", label: "New", minor: false },
  { kind: "improvement", label: "Improved", minor: false },
  { kind: "fix", label: "Fixed", minor: true },
  { kind: "security", label: "Security & privacy", minor: true },
];

export interface ReleaseChangeGroup {
  readonly kind: ReleaseChangeKind;
  readonly label: string;
  readonly minor: boolean;
  readonly changes: readonly ShownReleaseChange[];
}

/** A release's changes by kind, in RELEASE_CHANGE_KINDS order, each in the order written; kinds without a change are left out. */
export const groupReleaseChanges = (
  changes: readonly ShownReleaseChange[]
): readonly ReleaseChangeGroup[] =>
  RELEASE_CHANGE_KINDS.flatMap((each) => {
    const of = changes.filter((change) => change.kind === each.kind);

    return of.length === 0 ? [] : [{ ...each, changes: of }];
  });

/** What capReleaseChanges keeps, and how many changes it left out. */
export interface CappedReleaseChanges {
  readonly shown: readonly ReleaseChangeGroup[];
  readonly hidden: number;
}

/** The first `limit` changes of the groups, in order, and how many were left out. */
export const capReleaseChanges = (
  groups: readonly ReleaseChangeGroup[],
  limit: number
): CappedReleaseChanges => {
  let left = limit;

  const shown = groups.flatMap((group) => {
    const changes = group.changes.slice(0, Math.max(left, 0));

    left -= changes.length;

    return changes.length === 0 ? [] : [{ ...group, changes }];
  });

  const total = groups.reduce((sum, group) => sum + group.changes.length, 0);

  return { hidden: Math.max(total - limit, 0), shown };
};

const COUNTED: Record<ReleaseChangeKind, readonly [string, string]> = {
  feature: ["new feature", "new features"],
  fix: ["fix", "fixes"],
  improvement: ["improvement", "improvements"],
  security: ["security change", "security changes"],
};

/** What groups of changes hold, in words: "2 fixes and 1 security change". */
export const countReleaseChanges = (
  groups: readonly ReleaseChangeGroup[]
): string => {
  const parts = groups.map((group) => {
    const [one, many] = COUNTED[group.kind];

    return `${group.changes.length} ${group.changes.length === 1 ? one : many}`;
  });

  return parts.length <= 1
    ? parts.join("")
    : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1) ?? ""}`;
};

/** The What's new badge: every release since the one last seen, newest first. */
export interface WhatsNewView {
  readonly title: string;
  readonly releases: readonly ShownRelease[];
  /** Show Me runs the releases' walk: there are steps to show. */
  readonly tour: boolean;
}
