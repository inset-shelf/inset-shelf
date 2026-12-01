import { spawn } from "node:child_process";
import { once } from "node:events";
import path from "node:path";

import type { ClipboardSequence } from "./clipboard-privacy";

/**
 * The clipboard's change counter, which Electron doesn't expose: NSPasteboard's changeCount on macOS, the
 * clipboard sequence number (GetClipboardSequenceNumber) on Windows. One system helper (osascript,
 * Windows PowerShell) stays running and answers each newline on its input with the counter on a line of
 * its own. It reads only the counter, never what the clipboard holds.
 */

/** macOS: JavaScript for Automation, answering each line read with the general pasteboard's changeCount. */
const MAC_SCRIPT = `
ObjC.import("AppKit");
const input = $.NSFileHandle.fileHandleWithStandardInput;
const output = $.NSFileHandle.fileHandleWithStandardOutput;
for (;;) {
  const data = input.availableData;
  // JXA bridges 64-bit NSUInteger as a string ("0" on EOF).
  if (Number(data.length) === 0) { break; }
  const line = String($.NSPasteboard.generalPasteboard.changeCount) + "\\n";
  output.writeData($(line).dataUsingEncoding($.NSUTF8StringEncoding));
}
`;

/** Windows: user32's GetClipboardSequenceNumber, answered for each line read. */
const WINDOWS_SCRIPT = `
$ErrorActionPreference = 'Stop'
Add-Type -Namespace InsetShelf -Name Clipboard -MemberDefinition '[DllImport("user32.dll")] public static extern uint GetClipboardSequenceNumber();'
while ($null -ne [Console]::In.ReadLine()) {
  # 0 means the counter couldn't be read (no clipboard access): unknown, never a counter to compare.
  $sequence = [InsetShelf.Clipboard]::GetClipboardSequenceNumber()
  [Console]::Out.WriteLine($(if ($sequence -eq 0) { 'none' } else { $sequence }))
  [Console]::Out.Flush()
}
`;

export interface SequenceCommand {
  readonly file: string;
  readonly args: readonly string[];
}

/** The helper for a platform, by absolute path so nothing on PATH stands in for it; null where there is none. */
export const sequenceCommand = (
  platform: NodeJS.Platform,
  systemRoot: string | undefined
): SequenceCommand | null => {
  if (platform === "darwin") {
    return {
      args: ["-l", "JavaScript", "-e", MAC_SCRIPT],
      file: "/usr/bin/osascript",
    };
  }

  if (platform === "win32") {
    return {
      args: [
        "-NoLogo",
        "-NoProfile",
        "-NonInteractive",
        // UTF-16LE in base64, as PowerShell takes it: no quoting of the script on the command line.
        "-EncodedCommand",
        Buffer.from(WINDOWS_SCRIPT, "utf16le").toString("base64"),
      ],
      file: path.win32.join(
        systemRoot ?? "C:\\Windows",
        "System32",
        "WindowsPowerShell",
        "v1.0",
        "powershell.exe"
      ),
    };
  }

  return null;
};

/** What the helper answers when the system has no counter to give (Windows answers 0 without clipboard access). */
const UNKNOWN = "none";

/** Starting the helper (PowerShell compiles a small type first) may take a while; an answer after that doesn't. */
const START_TIMEOUT_MS = 5000;
const ANSWER_TIMEOUT_MS = 1000;

/** After this many helpers fail, the counter is given up on and reads fall back to reading twice. */
const MAX_FAILURES = 3;

/** What the reader uses of the helper's process: a child process with piped stdio. */
export interface HelperProcess {
  readonly stdin: {
    readonly write: (data: string) => void;
    readonly on: (event: "error", listener: () => void) => void;
  };
  readonly stdout: {
    readonly setEncoding: (encoding: "utf-8") => void;
    readonly on: (event: "data", listener: (chunk: string) => void) => void;
  };
  readonly stderr: { readonly resume: () => void };
  readonly on: (event: "error" | "exit", listener: () => void) => void;
  readonly kill: () => void;
}

export type Spawn = (command: SequenceCommand) => HelperProcess;

const spawnHidden: Spawn = ({ args, file }) =>
  spawn(file, args, { stdio: "pipe", windowsHide: true });

export interface SequenceReader {
  /** The counter now, waiting for the helper to start; null when it failed, the system had none, or there is no helper. */
  readonly read: ClipboardSequence;
  /** Starts the helper ahead of the first read, so that read doesn't wait for it. */
  readonly start: () => void;
  /** Ends the helper. */
  readonly stop: () => void;
}

interface Helper {
  readonly child: HelperProcess;
  /** Fires "line" when the helper writes a line (kept as `line`), or ends (`line` null). */
  readonly lines: EventTarget;
  line: string | null;
  ready: boolean;
  buffer: string;
}

/**
 * The counter read through the helper, started by `start` (at launch) or else by the first read. Reads are
 * answered one at a time, and a read made while the helper starts waits for its first answer.
 */
export const createSequenceReader = (
  command: SequenceCommand | null,
  spawnHelper: Spawn = spawnHidden
): SequenceReader => {
  let helper: Helper | null = null;
  let failures = 0;
  let tail: Promise<unknown> = Promise.resolve();

  /** Runs one exchange with the helper after the one before it has ended. */
  const serial = async <T>(task: () => Promise<T>): Promise<T> => {
    const run = tail.then(task);

    tail = run.catch(() => null);

    return await run;
  };

  const kill = (ended: Helper): void => {
    ended.line = null;
    ended.lines.dispatchEvent(new Event("line"));

    try {
      ended.child.kill();
    } catch {
      // Already gone.
    }
  };

  const fail = (failed: Helper): void => {
    if (helper === failed) {
      helper = null;
      failures += 1;
    }

    kill(failed);
  };

  const launch = (): Helper | null => {
    if (command === null || failures >= MAX_FAILURES) {
      return null;
    }

    let child: HelperProcess;

    try {
      child = spawnHelper(command);
    } catch {
      failures += 1;

      return null;
    }

    const started: Helper = {
      buffer: "",
      child,
      line: null,
      lines: new EventTarget(),
      ready: false,
    };

    child.stdout.setEncoding("utf-8");
    child.stdout.on("data", (chunk) => {
      started.buffer += chunk;

      const lines = started.buffer.split("\n");

      started.buffer = lines.pop() ?? "";

      for (const line of lines) {
        started.line = line;
        started.lines.dispatchEvent(new Event("line"));
      }
    });
    // Nothing on stderr is read, but it must not fill up and stall the helper.
    child.stderr.resume();
    child.on("error", () => {
      fail(started);
    });
    child.on("exit", () => {
      fail(started);
    });
    child.stdin.on("error", () => {
      fail(started);
    });

    return started;
  };

  const ask = async (
    asked: Helper,
    timeoutMs: number
  ): Promise<number | null> => {
    // It ended while this waited its turn.
    if (helper !== asked) {
      return null;
    }

    const answered = once(asked.lines, "line", {
      signal: AbortSignal.timeout(timeoutMs),
    })
      .then(() => true)
      .catch(() => false);

    asked.child.stdin.write("\n");

    const text = (await answered) ? (asked.line?.trim() ?? "") : "";

    // The helper is working but the system couldn't give the counter this time.
    if (text === UNKNOWN) {
      asked.ready = true;

      return null;
    }

    const value = Number(text);

    if (text === "" || !Number.isSafeInteger(value)) {
      // No answer in time, or not a counter: the helper is not to be trusted with the next one.
      fail(asked);

      return null;
    }

    asked.ready = true;

    return value;
  };

  const start = (): void => {
    if (helper !== null) {
      return;
    }

    helper = launch();

    if (helper !== null) {
      const warming = helper;

      void serial(async () => await ask(warming, START_TIMEOUT_MS));
    }
  };

  const read: ClipboardSequence = async () => {
    start();

    const current = helper;

    if (current === null) {
      return null;
    }

    // Queued behind the helper's first answer, so a read made while it starts waits for it.
    return await serial(async () =>
      current.ready ? await ask(current, ANSWER_TIMEOUT_MS) : null
    );
  };

  const stop = (): void => {
    if (helper !== null) {
      const stopped = helper;

      helper = null;
      kill(stopped);
    }
  };

  return { read, start, stop };
};
