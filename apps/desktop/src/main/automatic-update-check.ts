import { compareVersions } from "./tutorial/versions";
import type { UpdateState } from "./update-state";

/** How often the app checks for an update by itself while it runs. */
export const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;

/**
 * When to ask about an update an automatic check found: at once for the launch check, since the
 * user just opened the app, or the next time the shelf opens for the hourly check, so a dialog never
 * interrupts work in another app.
 */
export type UpdateOfferTiming = "now" | "whenShelfOpens";

export interface UpdateOffer {
  readonly version: string;
  readonly timing: UpdateOfferTiming;
}

/**
 * The checks the app makes by itself: when it starts, then every hour. They speak up only when an
 * update is found: "up to date" and a failed check (offline, rate limited) stay silent, since the
 * user asked for nothing.
 */
export interface AutomaticUpdateCheck {
  /**
   * Marks the next check as one answered with an offer at `timing`. A check the user caused, by
   * changing the update channel, isn't quiet: its "up to date" and failure notices still show.
   */
  readonly begin: (
    timing: UpdateOfferTiming,
    options?: { readonly quiet: boolean }
  ) => void;
  /** True while a state change belongs to a quiet check, so its notices are held back. */
  readonly active: () => boolean;
  /** Follows the updater; returns the offer to make once, when the check found an update. */
  readonly observe: (next: UpdateState) => UpdateOffer | null;
}

export const createAutomaticUpdateCheck = (): AutomaticUpdateCheck => {
  let pending: UpdateOfferTiming | null = null;
  let quiet = true;

  return {
    active: () => pending !== null && quiet,
    begin: (timing, options) => {
      pending = timing;
      quiet = options?.quiet ?? true;
    },
    observe: (next) => {
      if (pending === null) {
        return null;
      }

      switch (next.kind) {
        case "available": {
          const timing = pending;

          pending = null;

          return { timing, version: next.version };
        }

        case "upToDate":
        case "error": {
          pending = null;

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

/** An update an hourly check found, held until the shelf next opens. */
export interface HeldUpdateOffer {
  readonly hold: (version: string) => void;
  /** Forgets the held update, when the update channel changed and its offer no longer applies. */
  readonly clear: () => void;
  /** True while an update waits for the shelf to open. */
  readonly holds: () => boolean;
  /**
   * The version to offer now, once. Null when nothing is held, or when the update moved on in the
   * meantime (the user downloaded it from the menu, or a later check failed).
   */
  readonly take: (state: UpdateState) => string | null;
}

export const createHeldUpdateOffer = (): HeldUpdateOffer => {
  let held: string | null = null;

  return {
    clear: () => {
      held = null;
    },
    hold: (version) => {
      held = version;
    },
    holds: () => held !== null,
    take: (state) => {
      const version = held;

      if (version === null) {
        return null;
      }

      held = null;

      return state.kind === "available" && state.version === version
        ? version
        : null;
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
        detail: `It is older than your nightly version ${current}. Switch now to download it and restart Inset Shelf, or continue, and Inset Shelf will ask again when it finds a version at a later check.`,
        message: `Stable version ${version} is available`,
      }
    : {
        buttons: ["Update", "Continue with Current Version"],
        detail: `You have version ${current}. Update now to download it and restart Inset Shelf, or continue, and Inset Shelf will ask again when it finds a version at a later check.`,
        message: `Version ${version} is available`,
      };
