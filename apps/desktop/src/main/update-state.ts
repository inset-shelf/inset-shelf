export type UpdateState =
  | { readonly kind: "idle" }
  | { readonly kind: "checking" }
  | { readonly kind: "available"; readonly version: string }
  | {
      readonly kind: "downloading";
      readonly version: string;
      readonly percent: number;
    }
  | { readonly kind: "ready"; readonly version: string }
  | { readonly kind: "upToDate" }
  | { readonly kind: "error"; readonly message: string };

/** Every step is a user's choice: check, then download, then restart. */
export type UpdateEvent =
  | { readonly type: "check" }
  | { readonly type: "found"; readonly version: string }
  | { readonly type: "notFound" }
  | { readonly type: "download" }
  | { readonly type: "dismiss" }
  | { readonly type: "progress"; readonly percent: number }
  | { readonly type: "downloaded" }
  | { readonly type: "failed"; readonly message: string }
  /** The update channel changed: what was found on the old one no longer applies. */
  | { readonly type: "reset" };

export type UpdateAction =
  | "checkForUpdates"
  | "downloadUpdate"
  | "restartToUpdate";

export interface UpdateMenuItem {
  readonly label: string;
  /** Null while the updater is busy: the item is shown, but disabled. */
  readonly action: UpdateAction | null;
}

export const INITIAL_UPDATE_STATE: UpdateState = { kind: "idle" };

/** A check or a download is under way: what it answers belongs to the channel it started on. */
const working = (state: UpdateState): boolean =>
  state.kind === "checking" || state.kind === "downloading";

/** Nothing found yet, or nothing left to act on: a new check can start. */
const settled = (state: UpdateState): boolean =>
  state.kind === "idle" || state.kind === "upToDate" || state.kind === "error";

export const updateTransition = (
  state: UpdateState,
  event: UpdateEvent
): UpdateState => {
  switch (event.type) {
    case "check": {
      return settled(state) ? { kind: "checking" } : state;
    }

    case "found": {
      // From "available": a quiet refresh found the latest release, which may be a newer one.
      return state.kind === "checking" || state.kind === "available"
        ? { kind: "available", version: event.version }
        : state;
    }

    case "notFound": {
      return state.kind === "checking" ? { kind: "upToDate" } : state;
    }

    case "download": {
      return state.kind === "available"
        ? { kind: "downloading", percent: 0, version: state.version }
        : state;
    }

    case "dismiss": {
      // "Continue with Current Version" puts the found update to sleep: the next check looks again,
      // so a newer release is what the next offer names.
      return state.kind === "available" ? INITIAL_UPDATE_STATE : state;
    }

    case "progress": {
      return state.kind === "downloading"
        ? {
            kind: "downloading",
            percent: Math.round(event.percent),
            version: state.version,
          }
        : state;
    }

    case "downloaded": {
      return state.kind === "downloading"
        ? { kind: "ready", version: state.version }
        : state;
    }

    case "failed": {
      // Once an update is ready, the only step left is installing it: when macOS rejects it there,
      // the update has to be checked and downloaded again.
      return { kind: "error", message: event.message };
    }

    case "reset": {
      // The channel never changes during a check or download (see channelCanChange).
      return working(state) ? state : INITIAL_UPDATE_STATE;
    }

    default: {
      return state;
    }
  }
};

/**
 * The update channel changes only while the updater is at rest: a check, a refresh, a download or a
 * quit or restart under way would otherwise answer for the channel the user just left.
 */
export const channelCanChange = (
  state: UpdateState,
  busy: { readonly quitting: boolean; readonly refreshing: boolean }
): boolean => !busy.quitting && !busy.refreshing && !working(state);

/** An update prompt still speaks for the offer on screen; one left open across a channel change doesn't. */
export const promptStillOffers = (
  version: string,
  state: UpdateState
): boolean => state.kind === "available" && state.version === version;

/**
 * The version the user chose, in the update prompt, to restart into once it is downloaded. The
 * choice lasts only while that version waits for a refresh or downloads: a failure, a finished
 * download, a reset or a newer release found meanwhile ends it.
 */
export const restartChoice = (
  choice: string | null,
  state: UpdateState
): string | null =>
  (state.kind === "available" || state.kind === "downloading") &&
  state.version === choice
    ? choice
    : null;

/** True when a check can start now: the updater is not already checking, downloading or holding an update. */
export const checkStarts = (state: UpdateState): boolean =>
  updateTransition(state, { type: "check" }) !== state;

export const updateMenuItem = (state: UpdateState): UpdateMenuItem => {
  switch (state.kind) {
    case "checking": {
      return { action: null, label: "Checking for Updates…" };
    }

    case "available": {
      return {
        action: "downloadUpdate",
        label: `Download Update to v${state.version}…`,
      };
    }

    case "downloading": {
      return {
        action: null,
        label: `Downloading v${state.version}… ${state.percent}%`,
      };
    }

    case "ready": {
      return {
        action: "restartToUpdate",
        label: `Restart to Update to v${state.version}`,
      };
    }

    case "idle":
    case "upToDate":
    case "error": {
      return { action: "checkForUpdates", label: "Check for Updates…" };
    }

    default: {
      return state satisfies never;
    }
  }
};

/** A message that ends as a sentence does, with one full stop. */
const sentence = (message: string): string =>
  /[.!?…]$/u.test(message.trimEnd())
    ? message.trimEnd()
    : `${message.trimEnd()}.`;

/** What to tell the user once, when a step changes: the answer to a check, or a finished download. */
export const updateNotice = (
  previous: UpdateState,
  next: UpdateState
): string | null => {
  if (next.kind === "ready" && previous.kind !== "ready") {
    return `Version ${next.version} is ready. Restart Inset Shelf to update.`;
  }

  if (previous.kind === "downloading" && next.kind === "error") {
    return `Couldn’t download the update: ${sentence(next.message)}`;
  }

  if (previous.kind === "ready" && next.kind === "error") {
    return `Couldn’t install the update: ${sentence(next.message)}`;
  }

  if (previous.kind !== "checking") {
    return null;
  }

  switch (next.kind) {
    case "upToDate": {
      return "Inset Shelf is up to date.";
    }

    case "available": {
      return `Version ${next.version} is available. Choose Download Update in the menu.`;
    }

    case "error": {
      return `Couldn’t check for updates: ${sentence(next.message)}`;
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
};

/** Waits for a request to the updater. Failures are reported through its "error" event, so here they are only consumed. */
export const settleRequest = async <Result>(
  request: () => Promise<Result>
): Promise<void> => {
  try {
    await request();
  } catch {
    // Reported through the "error" event.
  }
};
