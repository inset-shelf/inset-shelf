import type { UpdateState } from "./update-state";

/**
 * The check the app makes by itself when it starts. It speaks up only when an update is found:
 * "up to date" and a failed check (offline, rate limited) stay silent, since the user asked for nothing.
 */
export interface LaunchUpdateCheck {
  /** Marks the next check as the launch's own. */
  readonly begin: () => void;
  /** True while a state change belongs to the launch check, so its notices are held back. */
  readonly active: () => boolean;
  /** Follows the updater; returns the version to offer once, when the check found one. */
  readonly observe: (next: UpdateState) => string | null;
}

export const createLaunchUpdateCheck = (): LaunchUpdateCheck => {
  let pending = false;

  return {
    active: () => pending,
    begin: () => {
      pending = true;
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

export const updatePromptText = (
  current: string,
  version: string
): UpdatePromptText => ({
  buttons: ["Update", "Continue with Current Version"],
  detail: `You have version ${current}. Update now to download it and restart Inset Shelf, or continue and choose Download Update in the menu later.`,
  message: `Version ${version} is available`,
});
