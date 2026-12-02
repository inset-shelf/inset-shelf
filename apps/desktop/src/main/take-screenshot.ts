import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";

import { clipboard, shell } from "electron";
import { z } from "zod";

import type { ClipboardSequence, MarkedItem } from "./clipboard-privacy";
import { readSnipPng } from "./screenshot-clipboard";

const ExitError = z.object({
  code: z.number().int(),
  stderr: z.string().optional(),
});

// oxlint-disable-next-line strict-void-return -- node types execFile's callback overloads for promisify only loosely.
const execFileAsync = promisify(execFile);

const WINDOWS_POLL_MS = 250;

// The snip tool reports no cancel: Quick Capture stays hidden this long, its draft stashed meanwhile.
const WINDOWS_TIMEOUT_MS = 30_000;

/** Each seam may answer at once or later. */
type Soon<T> = T | Promise<T>;

export interface ScreenshotTakerSeams {
  readonly platform: NodeJS.Platform;
  /** Runs a program to its end; its exit code (null when it could not start) and what it wrote to stderr. */
  readonly run: (
    command: string,
    args: readonly string[]
  ) => Soon<{ readonly code: number | null; readonly stderr: string }>;
  readonly readFile: (file: string) => Soon<Uint8Array>;
  readonly removeFile: (file: string) => Soon<void>;
  readonly tempPath: () => string;
  readonly openExternal: (url: string) => Soon<void>;
  readonly clipboard: {
    readonly sequence: () => Soon<number | null>;
    /** The PNG on the clipboard at change `sequence`, or null when it holds none, is private, or moved on. */
    readonly readPng: (sequence: number) => Soon<Uint8Array | null>;
  };
  readonly wait: (ms: number) => Soon<void>;
  readonly now?: () => number;
}

export interface ScreenshotResult {
  /** The PNG the user selected, or null when they cancelled or it failed. */
  readonly png: Uint8Array | null;
  /** Why it failed, in the tool's own words; empty for a cancel, which is no failure. */
  readonly problem: string;
  /**
   * The picture may be no snip of the user's: Windows hands a snip over by
   * the clipboard, and another copy stayed there while the snip was open, so
   * a picture that came after it could be that copy's.
   */
  readonly doubted: boolean;
}

const CANCELLED: ScreenshotResult = { doubted: false, png: null, problem: "" };

const failed = (problem: string): ScreenshotResult => ({
  ...CANCELLED,
  problem,
});

export interface ScreenshotTaker {
  readonly take: () => Promise<ScreenshotResult>;
}

export const createScreenshotTaker = (
  seams: ScreenshotTakerSeams
): ScreenshotTaker => {
  const now = seams.now ?? Date.now;

  const takeOnMac = async (): Promise<ScreenshotResult> => {
    const file = seams.tempPath();

    try {
      // The system tool lives in /usr/sbin on macOS, not /usr/bin.
      const { code, stderr } = await seams.run("/usr/sbin/screencapture", [
        "-i",
        "-x",
        file,
      ]);

      if (code === null) {
        return failed("The screenshot tool could not start.");
      }

      // Esc exits quietly; a tool that can't capture says why on stderr (as when Screen Recording is denied).
      if (code !== 0) {
        return failed(stderr.trim().slice(0, 300));
      }

      // Cancelling (Esc) writes no file.
      const bytes = await seams.readFile(file);

      return bytes.byteLength === 0
        ? CANCELLED
        : { doubted: false, png: bytes, problem: "" };
    } catch {
      return CANCELLED;
    } finally {
      try {
        await seams.removeFile(file);
      } catch {
        // Already gone.
      }
    }
  };

  const takeOnWindows = async (): Promise<ScreenshotResult> => {
    const before = await seams.clipboard.sequence();

    // Without the counter nothing tells the snip's copy from an image that was already there, or copied later.
    if (before === null) {
      return CANCELLED;
    }

    await seams.openExternal("ms-screenclip:");

    // The snip comes by the clipboard: a change that carries no image is something else copied meanwhile.
    const start = now();
    let seen = before;
    // The change last seen gave no picture.
    let unread = false;
    // A change that gave no picture was still there a poll later: another copy. One gone by then was a snip half written.
    let doubted = false;

    // Each poll waits for the one before: the clipboard is read in turn, not at once.
    /* oxlint-disable no-await-in-loop */
    while (now() - start < WINDOWS_TIMEOUT_MS) {
      await seams.wait(WINDOWS_POLL_MS);

      const current = await seams.clipboard.sequence();

      if (current === seen) {
        doubted ||= unread;
      } else if (current !== null) {
        seen = current;

        const png = await seams.clipboard.readPng(current);

        if (png !== null && png.byteLength > 0) {
          return { doubted, png, problem: "" };
        }

        unread = true;
      }
    }
    /* oxlint-enable no-await-in-loop */

    return CANCELLED;
  };

  return {
    take: async () => {
      try {
        if (seams.platform === "darwin") {
          return await takeOnMac();
        }

        return seams.platform === "win32" ? await takeOnWindows() : CANCELLED;
      } catch {
        return CANCELLED;
      }
    },
  };
};

/**
 * The screenshot to save: one that is doubted only once the user, shown the
 * picture by `ask`, says it is the snip, and a cancel when they say it is
 * not. Nothing is asked about any other.
 */
export const keepUndoubted = async (
  taken: ScreenshotResult,
  ask: (png: Uint8Array) => Promise<boolean>
): Promise<ScreenshotResult> =>
  taken.png !== null && taken.doubted && !(await ask(taken.png))
    ? CANCELLED
    : taken;

/**
 * The PNG of the snip Quick Capture asked Windows for, while the clipboard
 * holds change `expected`, read as the watcher reads a snip (`readSnipPng`):
 * beside nothing but what Windows adds to every one. Null when it holds
 * none, is private, or moved on.
 */
export const readTakenSnip = async (
  expected: number,
  read: () => Promise<readonly MarkedItem[]>,
  sequence: ClipboardSequence
): Promise<Uint8Array | null> => {
  const blob = await readSnipPng(expected, read, sequence);

  return blob === null ? null : new Uint8Array(await blob.arrayBuffer());
};

/** The app's own taker, on the real platform. */
export const screenshotTaker = (sequence: ClipboardSequence): ScreenshotTaker =>
  createScreenshotTaker({
    clipboard: {
      readPng: async (expected) =>
        await readTakenSnip(
          expected,
          async () => await clipboard.read(),
          sequence
        ),
      sequence,
    },
    openExternal: async (url) => {
      await shell.openExternal(url);
    },
    platform: process.platform,
    readFile: async (file) => await readFile(file),
    removeFile: async (file) => {
      await rm(file, { force: true });
    },
    run: async (command, args) => {
      try {
        await execFileAsync(command, [...args]);

        return { code: 0, stderr: "" };
      } catch (error) {
        // A non-zero exit carries its code and stderr; one that never started carries none.
        const exit = ExitError.safeParse(error);

        return exit.success
          ? { code: exit.data.code, stderr: exit.data.stderr ?? "" }
          : { code: null, stderr: "" };
      }
    },
    tempPath: () => path.join(tmpdir(), `inset-shot-${randomUUID()}.png`),
    wait: async (ms) => {
      await sleep(ms);
    },
  });
