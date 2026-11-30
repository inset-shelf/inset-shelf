import { compareVersions } from "./tutorial/versions";
import type { UpdateState } from "./update-state";

/**
 * A check that offers the update it finds in a prompt: the one the app makes by itself when it
 * starts, and the one after the user changes the update channel. The launch's is quiet: "up to
 * date" and a failed check (offline, rate limited) say nothing, since the user asked for nothing.
 */
export interface LaunchUpdateCheck {
  /** Marks the next check as one that offers what it finds. */
  readonly begin: (options: { readonly quiet: boolean }) => void;
  /** True while a state change belongs to a quiet check, so its notices are held back. */
  readonly active: () => boolean;
  /** Follows the updater; returns the version to offer once, when the check found one. */
  readonly observe: (next: UpdateState) => string | null;
}

export const createLaunchUpdateCheck = (): LaunchUpdateCheck => {
  let pending = false;
  let quiet = false;

  return {
    active: () => pending && quiet,
    begin: (options) => {
      pending = true;
      ({ quiet } = options);
    },
    observe: (next) => {
      if (!pending) {
        return null;
      }

      switch (next.kind) {
        case "available": {
          pending = false;

          return next.version;
        }

        case "upToDate":
        case "error": {
          pending = false;

          return null;
        }

        case "idle":
        case "checking":
        case "downloading":
        case "ready": {
          return null;
        }

        default: {
          return next satisfies never;
        }
      }
    },
  };
};

export interface UpdatePromptText {
  readonly message: string;
  readonly detail: string;
  readonly buttons: readonly [string, string];
}

/** An older version is only offered to a nightly build that switched to stable, so it says so. */
export const updatePromptText = (
  current: string,
  version: string
): UpdatePromptText =>
  compareVersions(version, current) < 0
    ? {
        buttons: ["Switch to Stable", "Continue with Current Version"],
        detail: `It is older than your nightly version ${current}. Switch now to download it and restart Inset Shelf, or continue and choose Download Update in the menu later.`,
        message: `Stable version ${version} is available`,
      }
    : {
        buttons: ["Update", "Continue with Current Version"],
        detail: `You have version ${current}. Update now to download it and restart Inset Shelf, or continue and choose Download Update in the menu later.`,
        message: `Version ${version} is available`,
      };
