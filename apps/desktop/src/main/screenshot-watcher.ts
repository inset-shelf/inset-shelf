import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { stat } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import {
  setImmediate as nextTurn,
  setTimeout as sleep,
} from "node:timers/promises";

import { app, clipboard, nativeImage } from "electron";
import type { NativeImage } from "electron";
import { z } from "zod";

import { isConcealedClipboard } from "./clipboard-privacy";
import type { ClipboardSequence } from "./clipboard-privacy";
import { followFolder } from "./follow-folder";
import type { FolderFollower } from "./follow-folder";
import {
  followSnips,
  inTurn,
  isScreenshotClipboard,
  readScreenshotPng,
  readSnipPng,
  sightSnip,
  snipPicture,
  snipPixels,
} from "./screenshot-clipboard";
import type { SnipSeen, SnipShown, SnipSighting } from "./screenshot-clipboard";

/**
 * Prints the clipboard's change count and types, as JSON, each time it changes; it stops on
 * its own once Inset Shelf is gone (its parent becomes launchd).
 */
const CLIPBOARD_SCRIPT = `
ObjC.import("AppKit");
ObjC.bindFunction("getppid", ["int", []]);
function run() {
  var board = $.NSPasteboard.generalPasteboard;
  var out = $.NSFileHandle.fileHandleWithStandardOutput;
  // JXA bridges 64-bit NSInteger as a string; convert so JSON emits a number.
  var last = Number(board.changeCount);
  while ($.getppid() !== 1) {
    delay(0.3);
    var count = Number(board.changeCount);
    if (count !== last) {
      last = count;
      // Each item's own types: the board's list adds converted and legacy names.
      var items = board.pasteboardItems.js;
      var types = [];
      for (var i = 0; i < items.length; i++) types = types.concat(ObjC.deepUnwrap(items[i].types) || []);
      out.writeData($(JSON.stringify({ count: count, types: types }) + "\\n").dataUsingEncoding($.NSUTF8StringEncoding));
    }
  }
}
`;

/**
 * Prints each change of the Windows clipboard as a line of JSON: Windows'
 * count of changes, and the full path of the program that owns the clipboard
 * then, or null. It listens from a window that is never shown, never opens
 * the clipboard, and stops on its own once Inset Shelf (`pid`) is gone.
 * Windows PowerShell compiles the C#, so it keeps to C# 5.
 */
const windowsClipboardScript = (pid: number): string => String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Windows.Forms -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace InsetShelf
{
    public sealed class ClipboardWatch : NativeWindow
    {
        const int WM_CLIPBOARDUPDATE = 0x031D;
        const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
        const int PATH_CHARS = 32768;
        static readonly IntPtr HWND_MESSAGE = new IntPtr(-3);
        static readonly UTF8Encoding Utf8 = new UTF8Encoding(false);
        static int parent;

        [DllImport("user32.dll", SetLastError = true)]
        static extern bool AddClipboardFormatListener(IntPtr window);

        [DllImport("user32.dll")]
        static extern uint GetClipboardSequenceNumber();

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

        readonly Stream output = Console.OpenStandardOutput();

        ClipboardWatch()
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
                    Report();
                }
                catch (Exception)
                {
                    Environment.Exit(1);
                }
            }

            base.WndProc(ref message);
        }

        void Report()
        {
            uint seq = GetClipboardSequenceNumber();
            string owner = OwnerPath();
            string line = "{\"seq\":" + seq.ToString(CultureInfo.InvariantCulture)
                + ",\"owner\":" + (owner == null ? "null" : Quote(owner)) + "}\n";
            byte[] bytes = Utf8.GetBytes(line);

            output.Write(bytes, 0, bytes.Length);
            output.Flush();
        }

        static string OwnerPath()
        {
            IntPtr window = GetClipboardOwner();

            if (window == IntPtr.Zero)
            {
                return null;
            }

            uint id;

            if (GetWindowThreadProcessId(window, out id) == 0 || id == 0)
            {
                return null;
            }

            IntPtr process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, id);

            if (process == IntPtr.Zero)
            {
                return null;
            }

            try
            {
                StringBuilder path = new StringBuilder(PATH_CHARS);
                uint size = (uint)path.Capacity;

                return QueryFullProcessImageName(process, 0, path, ref size) ? path.ToString() : null;
            }
            finally
            {
                CloseHandle(process);
            }
        }

        static string Quote(string text)
        {
            StringBuilder json = new StringBuilder(text.Length + 2);

            json.Append('"');

            foreach (char each in text)
            {
                if (each == '"' || each == '\\')
                {
                    json.Append('\\').Append(each);
                }
                else if (each < ' ')
                {
                    json.Append("\\u").Append(((int)each).ToString("x4", CultureInfo.InvariantCulture));
                }
                else
                {
                    json.Append(each);
                }
            }

            return json.Append('"').ToString();
        }

        static void ExitWithParent()
        {
            try
            {
                Process.GetProcessById(parent).WaitForExit();
            }
            catch (Exception)
            {
            }

            Environment.Exit(0);
        }

        public static void Run(int parentId)
        {
            parent = parentId;

            Thread wait = new Thread(new ThreadStart(ExitWithParent));

            wait.IsBackground = true;
            wait.Start();

            ClipboardWatch watch = new ClipboardWatch();

            Application.Run();
            GC.KeepAlive(watch);
        }
    }
}
'@
[InsetShelf.ClipboardWatch]::Run(${pid})
`;

const IMAGE_FILE = /\.(?:png|jpe?g|heic|tiff?)$/iu;

/** A file only just written, not one renamed or touched long after. */
const FRESH_MS = 15_000;

/** macOS marks its screenshots, whatever their name in the user's language. */
const SCREEN_CAPTURE_MARK = "com.apple.metadata:kMDItemIsScreenCapture";

/** Windows reports a file as it is made, before it is written; it is read again until it decodes. */
const LOAD_ATTEMPTS = 20;
const LOAD_RETRY_MS = 150;

/** Windows makes the Screenshots folder with the first screenshot saved; when even its parent can't be watched, it is looked for again. */
const FOLDER_RETRY_MS = 60_000;

const isMac = process.platform === "darwin";

/** The Screenshots folder's entry among the user's folders, where Snipping Tool and Win+PrtScn save. */
const WINDOWS_FOLDERS =
  "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders";

const WINDOWS_SCREENSHOTS = "{B7BEDE81-DF94-4682-A7D8-57A52620B86F}";

/** Prints the folder in UTF-8 with its %USERPROFILE% expanded, or nothing when the entry is missing. */
const WINDOWS_FOLDER_SCRIPT = `[Console]::OutputEncoding = [Text.Encoding]::UTF8; (Get-ItemProperty -Path '${WINDOWS_FOLDERS}' -Name '${WINDOWS_SCREENSHOTS}' -ErrorAction SilentlyContinue).'${WINDOWS_SCREENSHOTS}'`;

const run = async (
  command: string,
  args: readonly string[]
): Promise<string> => {
  try {
    const child = spawn(command, args, {
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    });

    child.stdout.setEncoding("utf-8");

    let output = "";

    for await (const chunk of child.stdout) {
      output += String(chunk);
    }

    return output.trim();
  } catch {
    return "";
  }
};

const screenshotSetting = async (key: string): Promise<string> =>
  await run("/usr/bin/defaults", ["read", "com.apple.screencapture", key]);

/** Where macOS saves screenshots as files, or null when they go to the clipboard. */
const macScreenshotFolder = async (): Promise<string | null> => {
  const target = await screenshotSetting("target");

  if (target !== "" && target !== "file") {
    return null;
  }

  const location = await screenshotSetting("location");

  if (location === "") {
    return path.join(homedir(), "Desktop");
  }

  return location.startsWith("~")
    ? path.join(homedir(), location.slice(1))
    : location;
};

const windowsPowerShell = (): string =>
  path.join(
    process.env.SystemRoot ?? "C:\\Windows",
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe"
  );

/** Where Windows saves screenshots, wherever the user moved the Screenshots folder. */
const windowsScreenshotFolder = async (): Promise<string> => {
  const folder = await run(windowsPowerShell(), [
    "-NoProfile",
    "-NonInteractive",
    "-Command",
    WINDOWS_FOLDER_SCRIPT,
  ]);

  return folder === ""
    ? path.join(app.getPath("pictures"), "Screenshots")
    : folder;
};

const screenshotFolder = async (): Promise<string | null> =>
  isMac ? await macScreenshotFolder() : await windowsScreenshotFolder();

/** The image in a file once it decodes, or null when it never does. */
const loadWritten = async (
  file: string,
  attempts: number
): Promise<NativeImage | null> => {
  const image = nativeImage.createFromPath(file);

  if (!image.isEmpty()) {
    return image;
  }

  if (attempts <= 1) {
    return null;
  }

  await sleep(LOAD_RETRY_MS);

  return await loadWritten(file, attempts - 1);
};

/** The screenshot's PNG on the clipboard as an image, read by `readPng` while the clipboard still holds change `count`; or null. */
const readClipboardImage = async (
  count: number,
  sequence: ClipboardSequence,
  readPng: typeof readSnipPng = readScreenshotPng
): Promise<NativeImage | null> => {
  try {
    const blob = await readPng(
      count,
      async () => await clipboard.read(),
      sequence
    );

    if (blob === null) {
      return null;
    }

    const image = nativeImage.createFromBuffer(
      Buffer.from(await blob.arrayBuffer())
    );

    return image.isEmpty() ? null : image;
  } catch {
    return null;
  }
};

const isScreenCapture = async (file: string): Promise<boolean> => {
  const attributes = await run("/usr/bin/xattr", ["--", file]);

  return attributes.split("\n").includes(SCREEN_CAPTURE_MARK);
};

/** One line from the macOS clipboard watcher: the clipboard's change count and types. */
const ChangeSchema = z.object({
  count: z.number().int(),
  types: z.array(z.string()),
});

const parseChange = (line: string): z.infer<typeof ChangeSchema> | null => {
  try {
    const parsed = ChangeSchema.safeParse(JSON.parse(line));

    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
};

/** What the watcher tells of. */
export interface ScreenshotEvents {
  /** A new screenshot, and the file it was saved as, if it was. */
  readonly onScreenshot: (image: NativeImage, file: string | null) => void;
  /** A screenshot told of without a file, a snip on the Windows clipboard, was then saved as this file. */
  readonly onSaved: (image: NativeImage, file: string) => void;
  /** The clipboard's change counter, so the screenshot read is the copy the watcher saw. */
  readonly sequence: ClipboardSequence;
}

/** A sighting with its image: the card that shows a snip is known by it. */
type Sighted = SnipSighting & { readonly image: NativeImage };

export interface ScreenshotWatcher {
  readonly start: () => void;
  readonly stop: () => void;
  /** The app is about to write the clipboard itself; that change is no screenshot. */
  readonly ignoreClipboard: () => void;
}

/** How long the macOS clipboard is ignored after the app writes it: macOS names no program for a change. Windows names the app, so a snip is never ignored there. */
const IGNORE_MS = 1500;

/**
 * How long a snip's image waits, once read, for the line of another program
 * that changed the clipboard before the read (`followSnips`). A guess: the
 * helper's delay was not measured.
 */
const SNIP_SETTLE_MS = 100;

const settleSnip = async (): Promise<void> => {
  await sleep(SNIP_SETTLE_MS);
  // After a busy main process, a timer that is due runs before a line that waits: one more turn lets the line in first.
  await nextTurn();
};

/** A new screenshot in the file, or null for any other file. */
const readScreenshotFile = async (
  file: string
): Promise<NativeImage | null> => {
  try {
    const info = await stat(file);

    if (!info.isFile() || Date.now() - info.birthtimeMs > FRESH_MS) {
      return null;
    }
  } catch {
    return null;
  }

  // On Windows every image in the Screenshots folder is one.
  if (isMac && !(await isScreenCapture(file))) {
    return null;
  }

  return await loadWritten(file, isMac ? 1 : LOAD_ATTEMPTS);
};

/**
 * Notices new screenshots. On macOS: copied to the clipboard (as macOS does
 * when screenshots go there) or saved to the screenshot folder. On Windows:
 * copied to the clipboard by Snipping Tool (Win+Shift+S), or saved to the
 * Screenshots folder, as Win+PrtScn does, and Snipping Tool when told to.
 * A snip that does both is one screenshot.
 */
export const createScreenshotWatcher = ({
  onSaved,
  onScreenshot,
  sequence,
}: ScreenshotEvents): ScreenshotWatcher => {
  let running = false;
  let child: ChildProcess | null = null;
  let folder: FolderFollower | null = null;
  let ignoreUntil = 0;
  // Files shown, and files being read: Windows reports one file several times.
  const seen = new Set<string>();
  const reading = new Set<string>();
  // The screenshots shown lately: a Windows snip is sighted more than once.
  let recent: readonly SnipShown<Sighted>[] = [];

  const sight = (sighting: Sighted): SnipSeen<Sighted> => {
    const sighted = sightSnip(recent, sighting);

    ({ recent } = sighted);

    return sighted;
  };

  const onClipboard = async (line: string): Promise<void> => {
    const change = parseChange(line);

    // A password manager's copy (concealed or transient) is never looked at, let alone read.
    if (
      Date.now() < ignoreUntil ||
      change === null ||
      isConcealedClipboard(change.types) ||
      !isScreenshotClipboard(change.types)
    ) {
      return;
    }

    const image = await readClipboardImage(change.count, sequence);

    if (image !== null) {
      onScreenshot(image, null);
    }
  };

  // Only a picture Snipping Tool put there, beside nothing but what Windows adds to every snip.
  const takeSnip = followSnips(
    async (seq) => await readClipboardImage(seq, sequence, readSnipPng),
    settleSnip
  );

  // Files reach `sight` in the order they were noticed, though one decodes late. The clipboard's changes do without: each is read long before the next snip.
  const fileInTurn = inTurn();

  const onSnip = async (line: string): Promise<void> => {
    const at = Date.now();
    const image = await takeSnip(line);

    if (image === null || !running) {
      return;
    }

    const snip = sight({
      at,
      from: "clipboard",
      image,
      picture: snipPicture(image.getSize()),
      pixels: snipPixels(image.toBitmap()),
    });

    if (snip.card === "show") {
      onScreenshot(image, null);
    }
  };

  const onFile = async (dir: string, name: string): Promise<void> => {
    const at = Date.now();
    const file = path.join(dir, name);

    if (
      name.startsWith(".") ||
      !IMAGE_FILE.test(name) ||
      seen.has(file) ||
      reading.has(file)
    ) {
      return;
    }

    reading.add(file);

    try {
      await fileInTurn(readScreenshotFile(file), (image) => {
        if (image === null || !running) {
          return;
        }

        seen.add(file);

        // Only a Windows snip is ever sighted on the clipboard, so on macOS every file shows.
        const snip = sight({
          at,
          from: "file",
          image,
          picture: snipPicture(image.getSize()),
        });

        if (snip.card === "show") {
          onScreenshot(image, file);
        } else if (snip.card === "name") {
          onSaved(snip.of.image, file);
        }
      });
    } finally {
      reading.delete(file);
    }
  };

  const watchFolder = async (): Promise<void> => {
    const dir = await screenshotFolder();

    if (dir === null || !running) {
      return;
    }

    // No access to the folder (macOS asks once for Desktop and Documents): only the clipboard is watched.
    // On Windows the folder may not be there yet: it is waited for, and the screenshot that makes it shows.
    folder = followFolder(
      dir,
      (name) => {
        void onFile(dir, name);
      },
      { retryMs: FOLDER_RETRY_MS, waitForFolder: !isMac }
    );
  };

  const watchClipboard = (): void => {
    child = isMac
      ? spawn(
          "/usr/bin/osascript",
          ["-l", "JavaScript", "-e", CLIPBOARD_SCRIPT],
          { stdio: ["ignore", "pipe", "ignore"] }
        )
      : spawn(
          windowsPowerShell(),
          [
            "-NoProfile",
            "-NonInteractive",
            "-EncodedCommand",
            // Base64 of UTF-16: the script reaches PowerShell whole, whatever quotes it holds.
            Buffer.from(
              windowsClipboardScript(process.pid),
              "utf16le"
            ).toString("base64"),
          ],
          { stdio: ["ignore", "pipe", "ignore"], windowsHide: true }
        );
    child.on("exit", () => {
      child = null;
    });
    // PowerShell that can't be started leaves the folder watched, and the app running.
    child.on("error", () => {
      child = null;
    });

    if (child.stdout !== null) {
      createInterface({ input: child.stdout }).on("line", (line) => {
        void (isMac ? onClipboard(line) : onSnip(line));
      });
    }
  };

  return {
    ignoreClipboard: () => {
      ignoreUntil = Date.now() + IGNORE_MS;
    },
    start: () => {
      if (
        running ||
        (process.platform !== "darwin" && process.platform !== "win32")
      ) {
        return;
      }

      running = true;

      watchClipboard();
      void watchFolder();
    },
    stop: () => {
      running = false;
      child?.kill();
      child = null;
      folder?.stop();
      folder = null;
    },
  };
};
