import { changelog } from "../../desktop/src/main/changelog";
import {
  groupReleaseChanges,
  showReleases,
} from "../../desktop/src/shared/release-notes";
import type { ReleaseChangeGroup } from "../../desktop/src/shared/release-notes";

export type {
  ReleaseChangeGroup,
  ReleaseChangeKind,
  ShownReleaseChange,
} from "../../desktop/src/shared/release-notes";

export type Platform = "mac" | "windows";

export interface GroupedRelease {
  readonly version: string;
  readonly groups: readonly ReleaseChangeGroup[];
}

export interface PlatformChangelogs {
  readonly mac: readonly GroupedRelease[];
  readonly windows: readonly GroupedRelease[];
}

const buildReleases = (mac: boolean): readonly GroupedRelease[] =>
  showReleases(changelog(mac)).map(({ changes, version }) => ({
    groups: groupReleaseChanges(changes),
    version,
  }));

/**
 * Every release from the desktop app's changelog, pre-grouped by kind for macOS
 * and Windows. Uses `showReleases` so internal spotlight steps and raw feedback
 * codes never reach the public site.
 */
export const getPlatformChangelogs = (): PlatformChangelogs => ({
  mac: buildReleases(true),
  windows: buildReleases(false),
});
