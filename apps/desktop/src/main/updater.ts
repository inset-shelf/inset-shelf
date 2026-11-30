import { existsSync } from "node:fs";
import path from "node:path";

import type { UpdateChannel } from "@shared/settings";
import { app, autoUpdater as squirrel, BrowserWindow } from "electron";
import electronUpdater from "electron-updater";

import { listenersAddedBy } from "./added-listeners";
import { updateFeed } from "./update-feed";
import { appendCappedLog } from "./update-log";
import {
  INITIAL_UPDATE_STATE,
  settleRequest,
  updateTransition,
} from "./update-state";
import type { UpdateEvent, UpdateState } from "./update-state";

const PRODUCT_NAME = "Inset Shelf";

type Listener = (next: UpdateState, previous: UpdateState) => void;

const ignore = (): void => undefined;

export interface Updater {
  readonly subscribe: (next: Listener) => void;
  /** Listens to the updater. Contacts nothing: every request below is a user's click. */
  readonly start: () => void;
  readonly state: () => UpdateState;
  /** A check the user asked for, answered with a notice. */
  readonly check: () => void;
  /**
   * Forgets what an earlier check found, after the update channel changed. A check or download
   * still under way is dropped when it answers, and the selected channel is checked then.
   */
  readonly reset: () => void;
  /** Downloads the update a check found, once the user chooses to. */
  readonly download: () => void;
  /** Quits and installs the downloaded update; `failed` runs if macOS rejects it and the app stays. */
  readonly restart: (failed: () => void) => void;
}

const cannotUpdate = (): string | null => {
  if (!app.isPackaged) {
    return "updates only run in the installed app";
  }

  // Only the Setup install has an uninstaller; the zip copies have nothing to update in place.
  if (
    process.platform === "win32" &&
    !existsSync(
      path.join(path.dirname(process.execPath), `Uninstall ${PRODUCT_NAME}.exe`)
    )
  ) {
    return "this copy came from a zip. Install it with the Setup file to get updates";
  }

  return null;
};

/** The installer waits for every window to close, and the app's windows only hide when asked to. */
const closeWindows = (): void => {
  for (const window of BrowserWindow.getAllWindows()) {
    window.destroy();
  }
};

/** Squirrel's errors run to many lines; the menu and notices show the first. */
const firstLine = (error: Error): string =>
  error.message.split("\n")[0] ?? "unknown error";

/** `channel` is read before each check, so a changed setting applies to the next one. */
export const createUpdater = (channel: () => UpdateChannel): Updater => {
  const { autoUpdater } = electronUpdater;
  const logFile = path.join(app.getPath("userData"), "updater.log");

  const log = (level: string, message: string): void => {
    try {
      appendCappedLog(
        logFile,
        `${new Date().toISOString()} ${level} ${message}\n`
      );
    } catch {
      // A missing log never stops an update.
    }
  };

  let state = INITIAL_UPDATE_STATE;
  let listener: Listener = ignore;
  let installing = false;
  // electron-updater answers a check made before the previous one settles with that previous
  // request, whose events have already fired, so such a check waits for the settle.
  let checkSettling = false;
  let checkAfterSettle = false;

  const dispatch = (event: UpdateEvent): void => {
    const previous = state;
    const next = updateTransition(previous, event);

    if (
      next === previous ||
      (next.kind === "downloading" &&
        previous.kind === "downloading" &&
        next.percent === previous.percent)
    ) {
      return;
    }

    state = next;
    log("state", JSON.stringify(next));
    listener(next, previous);
  };

  const blocked = cannotUpdate();

  /** After a request settles: true when it asked a channel the user has since left, or a check waited. */
  const checkAgain = (askedChannel: UpdateChannel): boolean => {
    const again = checkAfterSettle || channel() !== askedChannel;

    checkAfterSettle = false;

    return again;
  };

  const check = (): void => {
    if (checkSettling) {
      checkAfterSettle = true;

      return;
    }

    const before = state;
    const askedChannel = channel();

    dispatch({ channel: askedChannel, type: "check" });

    if (state === before) {
      return;
    }

    if (blocked !== null) {
      dispatch({ message: blocked, selected: askedChannel, type: "failed" });

      return;
    }

    const feed = updateFeed(askedChannel, app.getVersion());

    // The channel goes in the feed, not autoUpdater.channel: its setter also allows downgrades.
    autoUpdater.setFeedURL({
      channel: feed.channel,
      provider: "generic",
      url: feed.url,
    });
    autoUpdater.allowDowngrade = feed.allowDowngrade;
    log("info", `checking ${feed.url} for ${feed.channel}`);

    checkSettling = true;
    void (async () => {
      await settleRequest(async () => await autoUpdater.checkForUpdates());
      checkSettling = false;

      if (checkAgain(askedChannel)) {
        check();
      }
    })();
  };

  const download = (): void => {
    const before = state;
    const askedChannel = channel();

    dispatch({ channel: askedChannel, type: "download" });

    if (state === before) {
      return;
    }

    void (async () => {
      await settleRequest(async () => await autoUpdater.downloadUpdate());

      if (checkAgain(askedChannel)) {
        check();
      }
    })();
  };

  const start = (): void => {
    if (blocked !== null) {
      return;
    }

    autoUpdater.logger = {
      debug: (message: string) => {
        log("debug", message);
      },
      error: (message: string) => {
        log("error", message);
      },
      info: (message: string) => {
        log("info", message);
      },
      warn: (message: string) => {
        log("warn", message);
      },
    };

    // Nothing is fetched or installed unless the user asks.
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = false;

    autoUpdater.on("update-available", (info) => {
      dispatch({ selected: channel(), type: "found", version: info.version });
    });
    autoUpdater.on("update-not-available", () => {
      dispatch({ selected: channel(), type: "notFound" });
    });
    autoUpdater.on("download-progress", (progress) => {
      dispatch({ percent: progress.percent, type: "progress" });
    });
    autoUpdater.on("error", (error) => {
      dispatch({
        message: firstLine(error),
        selected: channel(),
        type: "failed",
      });
    });

    // Both platforms report a finished download here. With autoInstallOnAppQuit off, macOS's
    // Squirrel only fetches and verifies the update when the user chooses Restart (see restart).
    autoUpdater.on("update-downloaded", () => {
      dispatch({ selected: channel(), type: "downloaded" });
    });
  };

  return {
    check,
    download,
    reset: () => {
      dispatch({ type: "reset" });
    },
    restart: (failed) => {
      if (state.kind !== "ready" || installing) {
        return;
      }

      installing = true;
      log("info", `restarting to install ${state.version}`);

      // On macOS, Squirrel first fetches the update and checks its signature, so the windows
      // stay until it has: a rejected update then shows its error in the menu and a notice.
      if (process.platform !== "darwin") {
        closeWindows();
        autoUpdater.quitAndInstall(true, true);

        return;
      }

      squirrel.once("update-downloaded", closeWindows);

      // electron-updater adds a lasting install listener on each attempt: a rejected attempt's is
      // removed, so a later Restart installs once.
      let retire = ignore;

      squirrel.once("error", () => {
        squirrel.removeListener("update-downloaded", closeWindows);
        retire();
        installing = false;
        failed();
      });

      retire = listenersAddedBy(squirrel, "update-downloaded", () => {
        autoUpdater.quitAndInstall(true, true);
      });
    },
    start,
    state: () => state,
    subscribe: (next) => {
      listener = next;
    },
  };
};
