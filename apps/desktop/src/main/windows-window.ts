import { spawn } from "node:child_process";
import { once } from "node:events";
import { stat } from "node:fs/promises";
import path from "node:path";

import { isLocalAbsolutePath } from "@shared/local-path";
import { fitText, WINDOW_TITLE_MAX } from "@shared/shelf";
import type { WindowRef } from "@shared/shelf";
import { openWindows } from "get-windows";
import { z } from "zod";

/**
 * Windows' side of linked windows: the page a browser window shows and the
 * file an app window was opened with, read when the window is linked, and
 * the window brought to the front again when it is still open. Each runs a
 * small Windows PowerShell script, as clipboard-sequence.ts does; what a
 * script is asked about goes in on stdin, never on its command line.
 */

/** Browsers whose address bar is read through UI Automation: Chromium's and Firefox's kin. */
const BROWSERS = new Set([
  "arc.exe",
  "brave.exe",
  "chrome.exe",
  "chromium.exe",
  "firefox.exe",
  "floorp.exe",
  "librewolf.exe",
  "msedge.exe",
  "opera.exe",
  "thorium.exe",
  "vivaldi.exe",
  "waterfox.exe",
  "zen.exe",
]);

export const isBrowserApp = (appPath: string | null): boolean =>
  appPath !== null && BROWSERS.has(path.win32.basename(appPath).toLowerCase());

const MAX_URL = 2000;

/**
 * The page an address bar shows, as a link. Chromium leaves out "https://"
 * while the bar isn't focused, so an address without a scheme is read as
 * https. Words typed into the bar (a search, anything with a space) and
 * anything but http and https are no page.
 */
export const addressBarPage = (raw: string): string | null => {
  const text = raw.trim();

  if (text === "" || text.length > MAX_URL || /\s/u.test(text)) {
    return null;
  }

  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//iu.test(text);

  // "mailto:…", "javascript:…": a scheme without "//". A host and port ("localhost:3000") is still a page.
  if (!hasScheme && /^[a-z][a-z0-9+.-]*:(?!\d)/iu.test(text)) {
    return null;
  }

  const withScheme = hasScheme ? text : `https://${text}`;

  try {
    const url = new URL(withScheme);
    const web = url.protocol === "http:" || url.protocol === "https:";

    // Without a scheme, only something that names a host: "notes" alone is a word, not a site.
    const host =
      hasScheme || url.hostname.includes(".") || url.hostname === "localhost";

    return web && host && url.href.length <= MAX_URL ? url.href : null;
  } catch {
    return null;
  }
};

/** A Windows command line split into its arguments, as CommandLineToArgvW does for the common cases. */
export const commandLineArgs = (line: string): readonly string[] => {
  const args: string[] = [];
  let current = "";
  let quoted = false;
  let started = false;

  for (const char of line) {
    if (char === '"') {
      quoted = !quoted;
      started = true;
    } else if (!quoted && (char === " " || char === "\t")) {
      if (started) {
        args.push(current);
        current = "";
        started = false;
      }
    } else {
      current += char;
      started = true;
    }
  }

  if (started) {
    args.push(current);
  }

  return args;
};

const MAX_PATH = 1024;

/**
 * The file a window was opened with: an argument of its app's command line
 * that is an absolute local path, whose name the window's title shows, and
 * that is a file. Editors that open files in a running window (VS Code,
 * most of Office once open) have none, and give nothing.
 */
export const commandLineDocument = async (
  commandLine: string,
  title: string | null,
  isFile: (file: string) => Promise<boolean> = async (file) => {
    try {
      const found = await stat(file);

      return found.isFile();
    } catch {
      return false;
    }
  }
): Promise<string | null> => {
  if (title === null || title.trim() === "") {
    return null;
  }

  const shown = title.toLowerCase();

  // The first argument is the app itself.
  for (const arg of commandLineArgs(commandLine).slice(1)) {
    const name = path.win32.basename(arg).toLowerCase();

    if (
      arg.length <= MAX_PATH &&
      !arg.startsWith("-") &&
      isLocalAbsolutePath(arg) &&
      name !== "" &&
      shown.includes(name) &&
      // oxlint-disable-next-line no-await-in-loop -- the arguments are few, and the first that fits ends the search.
      (await isFile(arg))
    ) {
      return arg;
    }
  }

  return null;
};

/** What every script starts with: UTF-8 both ways, so names in any script survive, and errors kept quiet. */
const PRELUDE = `
$ErrorActionPreference = 'SilentlyContinue'
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$q = [Console]::In.ReadToEnd() | ConvertFrom-Json
`;

/**
 * Reads the first address bar of a browser window, breadth first through
 * its UI Automation tree, never into a page (a Document), so a field on the
 * page is never taken for it; and the command line of the window's process.
 */
const ORIGIN_SCRIPT = `${PRELUDE}
$url = ''
$cmd = ''
if ($q.browser) {
  Add-Type -AssemblyName UIAutomationClient
  Add-Type -AssemblyName UIAutomationTypes
  $types = [System.Windows.Automation.ControlType]
  $walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
  $root = [System.Windows.Automation.AutomationElement]::FromHandle([IntPtr][long]$q.hwnd)
  $queue = New-Object System.Collections.Queue
  if ($root) { $queue.Enqueue($root) }
  $seen = 0
  while ($queue.Count -gt 0 -and $seen -lt 1500 -and $url -eq '') {
    $element = $queue.Dequeue()
    $seen++
    $type = $element.Current.ControlType
    if ($type -eq $types::Edit) {
      $pattern = $null
      if ($element.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$pattern)) {
        $url = [string]$pattern.Current.Value
      }
      continue
    }
    if ($type -eq $types::Document) { continue }
    $child = $walker.GetFirstChild($element)
    while ($child) {
      $queue.Enqueue($child)
      $child = $walker.GetNextSibling($child)
    }
  }
}
$process = Get-CimInstance Win32_Process -Filter ('ProcessId = ' + [int]$q.pid)
if ($process) { $cmd = [string]$process.CommandLine }
[Console]::Out.Write((@{ url = [string]$url; commandLine = $cmd } | ConvertTo-Json -Compress))
`;

/**
 * Brings a window to the front: restored if minimized, then made the
 * foreground window. Windows allows that to a process the foreground app
 * (Inset, just clicked) started. Answers front, missed (Windows only
 * flashed its taskbar button) or gone.
 */
const FRONT_SCRIPT = `${PRELUDE}
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class InsetFront {
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr window);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr window);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr window, int command);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern void keybd_event(byte key, byte scan, uint flags, UIntPtr extra);
}
'@
$window = [IntPtr][long]$q.hwnd
$answer = 'gone'
if ([InsetFront]::IsWindow($window)) {
  if ([InsetFront]::IsIconic($window)) { [void][InsetFront]::ShowWindow($window, 9) }
  [void][InsetFront]::SetForegroundWindow($window)
  Start-Sleep -Milliseconds 50
  if ([InsetFront]::GetForegroundWindow() -ne $window) {
    # A press of Alt lifts Windows' lock on the foreground, as after Reopen all brought another window forward.
    [InsetFront]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero)
    [InsetFront]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)
    [void][InsetFront]::SetForegroundWindow($window)
    Start-Sleep -Milliseconds 50
  }
  $answer = if ([InsetFront]::GetForegroundWindow() -eq $window) { 'front' } else { 'missed' }
}
[Console]::Out.Write($answer)
`;

/** PowerShell, by absolute path so nothing on PATH stands in for it. */
const powerShell = (): string =>
  path.win32.join(
    process.env.SystemRoot ?? "C:\\Windows",
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe"
  );

/** Starting PowerShell, and compiling a type for FRONT_SCRIPT, takes a moment. */
const TIMEOUT_MS = 6000;

/** What a script is asked about: the window, and for ORIGIN_SCRIPT its process and whether it is a browser. */
interface ScriptInput {
  readonly hwnd: number;
  readonly pid?: number;
  readonly browser?: boolean;
}

/** Runs a script with `input` as JSON on stdin; what it printed, or null when it failed or timed out. */
const runScript = async (
  script: string,
  input: ScriptInput
): Promise<string | null> => {
  try {
    const child = spawn(
      powerShell(),
      [
        "-NoLogo",
        "-NoProfile",
        "-NonInteractive",
        "-EncodedCommand",
        Buffer.from(script, "utf16le").toString("base64"),
      ],
      {
        stdio: ["pipe", "pipe", "ignore"],
        timeout: TIMEOUT_MS,
        windowsHide: true,
      }
    );

    child.on("error", () => {
      // Answered below: no output, or no clean exit.
    });
    child.stdin.on("error", () => {
      // The script ended before reading; it then has nothing to say.
    });
    child.stdin.end(JSON.stringify(input), "utf-8");
    child.stdout.setEncoding("utf-8");

    let output = "";

    for await (const chunk of child.stdout) {
      output += String(chunk);
    }

    if (child.exitCode === null) {
      await once(child, "close");
    }

    return child.exitCode === 0 ? output.trim() : null;
  } catch {
    return null;
  }
};

const OriginAnswerSchema = z.object({
  commandLine: z.string().max(32_768).catch(""),
  url: z.string().max(4000).catch(""),
});

export interface WindowsOrigin {
  readonly url: string | null;
  readonly document: string | null;
}

const NONE: WindowsOrigin = { document: null, url: null };

/** The page a browser window shows and the file an app window was opened with; nothing where neither can be read. */
export const readWindowsOrigin = async (window: {
  readonly hwnd: number;
  readonly pid: number;
  readonly appPath: string | null;
  readonly title: string | null;
}): Promise<WindowsOrigin> => {
  const browser = isBrowserApp(window.appPath);

  const output = await runScript(ORIGIN_SCRIPT, {
    browser,
    hwnd: window.hwnd,
    pid: window.pid,
  });

  if (output === null) {
    return NONE;
  }

  try {
    const answer = OriginAnswerSchema.parse(JSON.parse(output));
    const url = browser ? addressBarPage(answer.url) : null;

    return {
      // A page is what a browser window reopens to; its command line names no file of the user's.
      document:
        url === null
          ? await commandLineDocument(answer.commandLine, window.title)
          : null,
      url,
    };
  } catch {
    return NONE;
  }
};

/** An open window, as get-windows lists it. */
export interface OpenWindow {
  readonly id: number;
  readonly title: string;
  readonly owner: { readonly name: string; readonly path: string };
}

/**
 * The open window a link was made from: the same app (its file, else its
 * name) and the same title, as the link keeps it.
 */
export const matchingWindow = <Listed extends OpenWindow>(
  listed: readonly Listed[],
  link: Pick<WindowRef, "app" | "appPath" | "title">
): Listed | null => {
  if (link.title === null) {
    return null;
  }

  return (
    listed.find((window) => {
      const sameApp =
        link.appPath === null
          ? link.app !== null && window.owner.name === link.app
          : window.owner.path.toLowerCase() === link.appPath.toLowerCase();

      return (
        sameApp &&
        window.title.trim() !== "" &&
        fitText(window.title.trim(), WINDOW_TITLE_MAX) === link.title
      );
    }) ?? null
  );
};

/**
 * Brings a window to the front. True while the window is open, even when
 * Windows only flashed its taskbar button instead, so a second copy of its
 * page or file is never opened beside it.
 */
export const bringWindowForward = async (hwnd: number): Promise<boolean> => {
  const answer = await runScript(FRONT_SCRIPT, { hwnd });

  return answer === "front" || answer === "missed";
};

/**
 * Brings the window a link was made from to the front, when it is still
 * open; false when it is gone or could not be brought forward.
 */
export const bringLinkedWindowForward = async (
  link: Pick<WindowRef, "app" | "appPath" | "title">
): Promise<boolean> => {
  let listed: readonly OpenWindow[];

  try {
    const all = await openWindows();

    listed = all.filter((window) => window.owner.processId !== process.pid);
  } catch {
    return false;
  }

  const open = matchingWindow(listed, link);

  // get-windows reports a HWND as signed; the script takes it unsigned.
  return (
    open !== null &&
    (await bringWindowForward(open.id < 0 ? open.id + 2 ** 32 : open.id))
  );
};
