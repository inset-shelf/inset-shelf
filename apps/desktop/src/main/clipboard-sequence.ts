import { spawn } from "node:child_process";
import { once } from "node:events";
import path from "node:path";

import type { ClipboardSequence } from "./clipboard-privacy";
import type { ClipboardChange, ClipboardLog } from "./screenshot-clipboard";

/**
 * The clipboard's change counter, which Electron doesn't expose: NSPasteboard's changeCount on macOS, the
 * clipboard sequence number (GetClipboardSequenceNumber) on Windows. One system helper (osascript,
 * Windows PowerShell) stays running and answers each newline on its input with the counter on a line of
 * its own. On Windows a line that says "changes" is answered with the counter and, after tabs, the
 * clipboard's latest changes as the helper's listener recorded them: each one's counter and the full
 * path of the program that owned the clipboard then, or nothing where Windows names none.
 * It reads only the counter and that path, never what the clipboard holds.
 */

/** The line that asks the helper for the changes it recorded, beside the counter. */
const CHANGES = "changes";

/** The line that tells the helper to stop recording and forget what it recorded, answered with the counter. */
const FORGET = "forget";

/** How long the helper records after the latest "changes" line, before it is told to forget. */
const RECORD_MS = 5000;

/** What the helper writes before its changes while its listener runs, and in their place when none does. */
const LISTENING = "+";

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

/**
 * Windows: user32's GetClipboardSequenceNumber, answered for each line read.
 * A window that is never shown hears each change of the clipboard as Windows
 * tells of it (WM_CLIPBOARDUPDATE), on a thread of its own, and records the
 * counter and the owner's path then: a look now and then would miss a
 * change, or name one change's owner for another. It records from a
 * "changes" line until a "forget" line, which also clears the record, and
 * keeps the latest 8 changes. A change is recorded only when the counter
 * reads the same before and after its owner: an owner read as the clipboard
 * changed again may be the next change's, whose own record follows. If the
 * listener can't be compiled or started, the counter is compiled alone and
 * "changes" is answered with no record. Windows PowerShell compiles the C#,
 * so it keeps to C# 5.
 */
const WINDOWS_SCRIPT = `
$ErrorActionPreference = 'Stop'
try {
  Add-Type -ReferencedAssemblies System.Windows.Forms -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace InsetShelf
{
    public sealed class ClipboardLog : NativeWindow
    {
        const int WM_CLIPBOARDUPDATE = 0x031D;
        const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
        const int PATH_CHARS = 32768;
        const int KEPT = 8;
        static readonly IntPtr HWND_MESSAGE = new IntPtr(-3);
        static readonly object Gate = new object();
        static readonly Queue<string> Changes = new Queue<string>();
        static bool recording;
        static uint last;
        static volatile bool listening;

        [DllImport("user32.dll", SetLastError = true)]
        static extern bool AddClipboardFormatListener(IntPtr window);

        [DllImport("user32.dll")]
        public static extern uint GetClipboardSequenceNumber();

        [DllImport("user32.dll")]
        static extern IntPtr GetClipboardOwner();

        [DllImport("user32.dll")]
        static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);

        [DllImport("kernel32.dll")]
        static extern IntPtr OpenProcess(uint access, bool inherit, uint process);

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
        static extern bool QueryFullProcessImageName(IntPtr process, uint flags, StringBuilder path, ref uint size);

        [DllImport("kernel32.dll")]
        static extern bool CloseHandle(IntPtr handle);

        ClipboardLog()
        {
            CreateParams window = new CreateParams();
            window.Parent = HWND_MESSAGE;
            CreateHandle(window);

            if (!AddClipboardFormatListener(Handle))
            {
                throw new Win32Exception(Marshal.GetLastWin32Error());
            }
        }

        protected override void WndProc(ref Message message)
        {
            if (message.Msg == WM_CLIPBOARDUPDATE)
            {
                try
                {
                    Record();
                }
                catch (Exception)
                {
                    listening = false;
                }
            }

            base.WndProc(ref message);
        }

        static void Record()
        {
            lock (Gate)
            {
                if (!recording)
                {
                    return;
                }
            }

            uint seq = GetClipboardSequenceNumber();
            string owner = OwnerPath();

            if (GetClipboardSequenceNumber() != seq)
            {
                return;
            }

            lock (Gate)
            {
                if (!recording || seq == 0 || seq == last)
                {
                    return;
                }

                last = seq;
                Changes.Enqueue(seq.ToString(CultureInfo.InvariantCulture) + "\\t" + owner);

                while (Changes.Count > KEPT)
                {
                    Changes.Dequeue();
                }
            }
        }

        public static string Log()
        {
            if (!listening)
            {
                return "-";
            }

            lock (Gate)
            {
                recording = true;

                return Changes.Count == 0 ? "${LISTENING}" : "${LISTENING}\\t" + string.Join("\\t", Changes);
            }
        }

        public static void Forget()
        {
            lock (Gate)
            {
                recording = false;
                Changes.Clear();
                last = 0;
            }
        }

        static string OwnerPath()
        {
            IntPtr window = GetClipboardOwner();

            if (window == IntPtr.Zero)
            {
                return "";
            }

            uint id;

            if (GetWindowThreadProcessId(window, out id) == 0 || id == 0)
            {
                return "";
            }

            IntPtr process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, id);

            if (process == IntPtr.Zero)
            {
                return "";
            }

            try
            {
                StringBuilder path = new StringBuilder(PATH_CHARS);
                uint size = (uint)path.Capacity;

                return QueryFullProcessImageName(process, 0, path, ref size) ? path.ToString() : "";
            }
            finally
            {
                CloseHandle(process);
            }
        }

        static void Pump(object started)
        {
            ClipboardLog window = null;

            try
            {
                window = new ClipboardLog();
                listening = true;
            }
            catch (Exception)
            {
            }

            ((ManualResetEvent)started).Set();

            if (window == null)
            {
                return;
            }

            try
            {
                Application.Run();
            }
            finally
            {
                listening = false;
            }

            GC.KeepAlive(window);
        }

        public static void Listen()
        {
            ManualResetEvent started = new ManualResetEvent(false);
            Thread pump = new Thread(new ParameterizedThreadStart(Pump));

            pump.IsBackground = true;
            pump.SetApartmentState(ApartmentState.STA);
            pump.Start(started);
            started.WaitOne();
        }
    }
}
'@
  $clipboard = [InsetShelf.ClipboardLog]
  $clipboard::Listen()
  $recorded = $true
} catch {
  $recorded = $false
  Add-Type -Namespace InsetShelf -Name Clipboard -MemberDefinition '[DllImport("user32.dll")] public static extern uint GetClipboardSequenceNumber();'
  $clipboard = [InsetShelf.Clipboard]
}
while ($null -ne ($asked = [Console]::In.ReadLine())) {
  if ($recorded -and $asked -eq '${FORGET}') {
    try { $clipboard::Forget() } catch { }
    $log = $null
  }
  # 0 means the counter couldn't be read (no clipboard access): unknown, never a counter to compare.
  $sequence = $clipboard::GetClipboardSequenceNumber()
  $answer = if ($sequence -eq 0) { 'none' } else { "$sequence" }
  if ($sequence -ne 0 -and $asked -eq '${CHANGES}') {
    $log = '-'
    if ($recorded) {
      try { $log = $clipboard::Log() } catch { $log = '-' }
    }
    $answer = "$sequence\`t$log"
  }
  [Console]::Out.WriteLine($answer)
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
  /**
   * The counter now, and the clipboard's latest changes as the helper's
   * listener recorded them (`ClipboardLog`). Asking starts the record, and
   * the helper is told to forget it 5 seconds after the latest ask.
   * `changes` is null where nothing listens, as on macOS. Null as `read` is.
   */
  readonly changes: () => Promise<ClipboardLog | null>;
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

/** The helper's answer to a line: the counter, and what it wrote after it, between tabs. */
interface Answer {
  readonly seq: number;
  readonly fields: readonly string[];
}

/** The changes in the helper's answer, a counter and an owner each; null when nothing listens or they can't be read. */
const recordedChanges = ([state, ...fields]: readonly string[]):
  | readonly ClipboardChange[]
  | null => {
  if (state !== LISTENING || fields.length % 2 !== 0) {
    return null;
  }

  const changes: ClipboardChange[] = [];

  for (let index = 0; index < fields.length; index += 2) {
    const [seq = "", owner = ""] = fields.slice(index, index + 2);

    if (seq === "" || !Number.isSafeInteger(Number(seq))) {
      return null;
    }

    changes.push({ owner: owner === "" ? null : owner, seq: Number(seq) });
  }

  return changes;
};

/**
 * The counter read through the helper, started by `start` (at launch) or else by the first read. Reads are
 * answered one at a time, and a read made while the helper starts waits for its first answer.
 */
export const createSequenceReader = (
  command: SequenceCommand | null,
  spawnHelper: Spawn = spawnHidden,
  recordMs = RECORD_MS
): SequenceReader => {
  let helper: Helper | null = null;
  let forgetting: NodeJS.Timeout | undefined;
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

  /** The helper's answer to a line that says `word`. */
  const ask = async (
    asked: Helper,
    timeoutMs: number,
    word = ""
  ): Promise<Answer | null> => {
    // It ended while this waited its turn.
    if (helper !== asked) {
      return null;
    }

    const answered = once(asked.lines, "line", {
      signal: AbortSignal.timeout(timeoutMs),
    })
      .then(() => true)
      .catch(() => false);

    asked.child.stdin.write(`${word}\n`);

    const [text = "", ...fields] = (await answered)
      ? (asked.line ?? "").split("\t").map((part) => part.trim())
      : [];

    // The helper is working but the system couldn't give the counter this time.
    if (text === UNKNOWN) {
      asked.ready = true;

      return null;
    }

    const seq = Number(text);

    if (text === "" || !Number.isSafeInteger(seq)) {
      // No answer in time, or not a counter: the helper is not to be trusted with the next one.
      fail(asked);

      return null;
    }

    asked.ready = true;

    return { fields, seq };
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

  /** The helper's answer to `word`, waiting for it to start. */
  const answer = async (word: string): Promise<Answer | null> => {
    start();

    const current = helper;

    if (current === null) {
      return null;
    }

    // Queued behind the helper's first answer, so a read made while it starts waits for it.
    return await serial(async () =>
      current.ready ? await ask(current, ANSWER_TIMEOUT_MS, word) : null
    );
  };

  const read: ClipboardSequence = async () => {
    const counted = await answer("");

    return counted?.seq ?? null;
  };

  const stop = (): void => {
    clearTimeout(forgetting);

    if (helper !== null) {
      const stopped = helper;

      helper = null;
      kill(stopped);
    }
  };

  /** Tells the running helper to forget its record; one that ended took its record with it. */
  const forget = (): void => {
    const current = helper;

    if (current?.ready === true) {
      void serial(async () => await ask(current, ANSWER_TIMEOUT_MS, FORGET));
    }
  };

  const changes = async (): Promise<ClipboardLog | null> => {
    const answered = await answer(CHANGES);

    clearTimeout(forgetting);
    forgetting = setTimeout(forget, recordMs);
    forgetting.unref();

    return answered === null
      ? null
      : { changes: recordedChanges(answered.fields), seq: answered.seq };
  };

  return { changes, read, start, stop };
};
