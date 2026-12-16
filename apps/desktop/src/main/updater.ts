import { existsSync } from "node:fs";
import path from "node:path";

import type { UpdateChannel } from "@shared/settings";
import { app, autoUpdater as squirrel, BrowserWindow } from "electron";
import electronUpdater from "electron-updater";

import { listenersAddedBy } from "./added-listeners";
import { reportUpdateDownloaded, updateCountBody } from "./update-count";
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
  /** Forgets what an earlier check found, after the update channel changed. */
  readonly reset: () => void;
  /**
   * Looks again while a found update waits for the shelf to open, so the offer names the latest
   * release. Silent: a newer release replaces the found one; anything else leaves it as it is.
   */
  readonly refresh: (settled: () => void) => void;
  /** True while a refresh is looking: an offer waits for it, and a download starts after it. */
  readonly refreshing: () => boolean;
  /** Downloads the update a check found, once the user chooses to. */
  readonly download: () => void;
  /** Puts a found update the user declined to sleep: the next check looks for the latest again. */
  readonly dismiss: () => void;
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

  const check = (): void => {
    const before = state;

    dispatch({ type: "check" });

    if (state === before) {
      return;
    }

    if (blocked !== null) {
      dispatch({ message: blocked, type: "failed" });

      return;
    }

    const feed = updateFeed(channel(), app.getVersion());

    // The channel goes in the feed, not autoUpdater.channel: its setter also allows downgrades.
    autoUpdater.setFeedURL({
      channel: feed.channel,
      provider: "generic",
      url: feed.url,
    });
    autoUpdater.allowDowngrade = feed.allowDowngrade;
    log("info", `checking ${feed.url} for ${feed.channel}`);

    void settleRequest(async () => await autoUpdater.checkForUpdates());
  };

  let refreshing = false;
  /** The version a click chose while a refresh was looking: only that release is downloaded. */
  let downloadAfterRefresh: string | null = null;

  const download = (): void => {
    // A refresh may be about to name a newer release: the download waits for it.
    if (refreshing) {
      downloadAfterRefresh = state.kind === "available" ? state.version : null;

      return;
    }

    const before = state;

    dispatch({ type: "download" });

    if (state === before) {
      return;
    }

    void settleRequest(async () => await autoUpdater.downloadUpdate());
  };

  const refresh = (settled: () => void): void => {
    if (state.kind !== "available" || refreshing || blocked !== null) {
      return;
    }

    refreshing = true;
    void (async () => {
      await settleRequest(async () => await autoUpdater.checkForUpdates());
      refreshing = false;

      // A newer release found meanwhile is a new choice: the menu now names it.
      const chosen = downloadAfterRefresh;

      downloadAfterRefresh = null;

      if (
        chosen !== null &&
        state.kind === "available" &&
        state.version === chosen
      ) {
        download();
      }

      settled();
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
      dispatch({ type: "found", version: info.version });
    });
    autoUpdater.on("update-not-available", () => {
      // A refresh finding nothing keeps the update it already found.
      dispatch({ type: "notFound" });
    });
    autoUpdater.on("download-progress", (progress) => {
      dispatch({ percent: progress.percent, type: "progress" });
    });
    autoUpdater.on("error", (error) => {
      // A refresh that fails (offline) keeps the update it already found.
      if (refreshing && state.kind === "available") {
        log("warn", `refresh failed: ${firstLine(error)}`);

        return;
      }

      dispatch({ message: firstLine(error), type: "failed" });
    });

    // Both platforms report a finished download here. With autoInstallOnAppQuit off, macOS's
    // Squirrel only fetches and verifies the update when the user chooses Restart (see restart).
    autoUpdater.on("update-downloaded", (info) => {
      dispatch({ type: "downloaded" });
      // One anonymous count per finished download the user chose: versions, channel, OS and arch.
      void reportUpdateDownloaded(
        updateCountBody(
          app.getVersion(),
          info.version,
          process.platform,
          process.arch
        )
      );
    });
  };

  return {
    check,
    dismiss: () => {
      dispatch({ type: "dismiss" });
    },
    download,
    reset: () => {
      dispatch({ type: "reset" });
    },
    refresh,
    refreshing: () => refreshing,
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

      // oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment -- Electron's autoUpdater is a native EventEmitter.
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
