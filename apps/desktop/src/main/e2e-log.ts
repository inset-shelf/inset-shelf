import { appendFileSync } from "node:fs";

import type { CodeEditor } from "@shared/code-editors";
import { app, BrowserWindow } from "electron";
import type { Rectangle } from "electron";

export type E2eEvent =
  | "launch"
  | "keysReady"
  | "shelfShown"
  | "shelfHidden"
  | "doubleTap"
  /** The capture keys saved a selection or a screenshot card at once, and its receipt showed. */
  | "receiptShown"
  /** Quick Capture opened, on a selection or empty. */
  | "captureShown"
  /** Quick Capture, already open, came forward and showed `line` in its page. */
  | "captureSaid"
  | "selection"
  | "itemAdded"
  | "drawingShown"
  // The screenshot card showed, at `bounds` on the display with `workArea`.
  | "screenshotShown"
  | "screenshotInCapture"
  /** The screenshot card's own file came back in a drop on the shelf, and went the card's way: `to` an item, or the shelf. */
  | "shotDropped"
  | "saveFailed"
  | "copied"
  // Recall: the pill showed, with `count` open items from the window in front.
  | "recallShown"
  /** A global key combination fired: capture or show/hide. */
  | "captureKeys"
  | "toggleKeys"
  | "recordingShortcut"
  | "shortcutsChanged"
  // A notice: main sent it (`text`, `tone`, and `via` the shelf page or the toast window), then the shelf page put it on screen. The toast window reports nothing, so a notice sent its way is never logged as shown.
  | "noticeSent"
  | "noticeShown"
  // Windows: a left click on the notification-area icon, and what it did (`kind`: show, focus or hide).
  | "trayClicked";

export interface E2eDetails {
  readonly bounds?: Rectangle;
  /** The work area of the display the shelf opened on, or the screenshot card showed on. */
  readonly workArea?: Rectangle;
  readonly itemId?: string;
  /** How many pictures and files an entry added or copied holds. */
  readonly attachments?: number;
  readonly kind?: string;
  readonly via?: string;
  readonly text?: string;
  readonly restored?: boolean;
  /** Another app held the clipboard, so the selection wasn't copied. */
  readonly busy?: boolean;
  /** The clipboard's formats had no data, so the selection wasn't copied. */
  readonly unreadable?: boolean;
  /** The line Quick Capture opened with or showed while open, such as why the selection wasn't read. */
  readonly line?: string;
  /** Another app still held the clipboard when time ran out: whether it was put back couldn't be read. */
  readonly unchecked?: boolean;
  readonly count?: number;
  /** Why something couldn't be saved. */
  readonly reason?: string;
  readonly tone?: string;
  /** Where a drop of the card's own file went: an item, or the shelf. */
  readonly to?: string;
  /** Keyboard Shortcuts started (true) or stopped recording. */
  readonly on?: boolean;
  /** Every shortcut's keys after a change. */
  readonly keys?: Readonly<Record<string, string | null>>;
}

/**
 * An environment variable that only the dev run and the `package:e2e` build
 * honour: a released app ignores it, so no other process can steer it.
 */
export const e2eEnv = (name: string): string | undefined =>
  !app.isPackaged || (typeof __INSET_E2E__ !== "undefined" && __INSET_E2E__)
    ? process.env[name]
    : undefined;

/**
 * The desktop test's stand-in editor, scripts/e2e/source.swift, whose window
 * names a file, and which opens one through a scheme its bundle registers.
 * Only the capture's code place and its way back read it, never recall.
 */
export const E2E_EDITORS: readonly CodeEditor[] =
  (e2eEnv("INSET_E2E_LOG") ?? "") === ""
    ? []
    : [
        {
          apps: ["source"],
          document: "file",
          open: {
            atLine: "inset-e2e-source://file{path}:{line}",
            file: "inset-e2e-source://file{path}",
            scheme: "inset-e2e-source://",
          },
          title: ["file", "project"],
        },
      ];

export const e2eLog = (event: E2eEvent, details: E2eDetails = {}): void => {
  const logFile = e2eEnv("INSET_E2E_LOG");

  if (logFile === undefined || logFile === "") {
    return;
  }

  const windows = BrowserWindow.getAllWindows().filter((window) =>
    window.isVisible()
  ).length;

  // A trial's log is for the trial: a disk that refuses it never stops what the app was doing.
  try {
    appendFileSync(
      logFile,
      `${JSON.stringify({ event, t: Date.now(), ...details, windows })}\n`
    );
  } catch (error) {
    console.warn(`The test log couldn’t be written: ${String(error)}`);
  }
};
