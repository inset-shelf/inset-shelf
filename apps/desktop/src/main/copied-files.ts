import { fileURLToPath } from "node:url";

import type { ClipboardEntry } from "./copy-source";

/** How a copied file sits on the clipboard: the macOS pasteboard's file URL, or a URI list elsewhere. */
export const COPIED_FILE_TYPES = [
  'electron application/osclipboard;format="public.file-url"',
  "text/uri-list",
] as const;

const DRIVE = /^\/[A-Za-z]:/u;

/**
 * The share of this computer's own that a Windows address names. Explorer
 * copies a file reached as \\localhost\c$ under file://localhost/c$/…; the
 * host that names this computer reads as none, and the path left starts at
 * no drive. Null for an address of any other shape.
 */
const localShare = (url: string): string | null => {
  const address = URL.parse(url);

  if (address === null || address.host !== "" || DRIVE.test(address.pathname)) {
    return null;
  }

  try {
    return `\\\\localhost${decodeURIComponent(address.pathname).replaceAll("/", "\\")}`;
  } catch {
    return null;
  }
};

/** An address as it reads, for its file's name; as it is where it can't be read. */
const asWritten = (url: string): string => {
  try {
    return decodeURI(url);
  } catch {
    return url;
  }
};

/**
 * A copied file's path. A file on a share has its share's path, on this
 * computer's own too, and an address that names no path stays an address:
 * neither is a file on this computer, so the shelf refuses each by its name
 * and drops none unsaid.
 */
const pathOf = (line: string, windows: boolean): string | null => {
  const url = line.trim();

  if (!url.startsWith("file:")) {
    return null;
  }

  try {
    return fileURLToPath(url, { windows });
  } catch {
    return (windows ? localShare(url) : null) ?? asWritten(url);
  }
};

/** A format's words; a bookmark is never a file. */
const textOf = async (item: ClipboardEntry, type: string): Promise<string> => {
  const value = await item.getType(type);

  return value instanceof Blob ? await value.text() : "";
};

/** One item's file URLs: a URI list holds every file Explorer copied, a pasteboard item holds one of Finder's. */
const urlsOf = async (item: ClipboardEntry): Promise<readonly string[]> => {
  if (item.types.includes("text/uri-list")) {
    const list = await textOf(item, "text/uri-list");

    return list.split(/\r?\n/u).filter((line) => !line.startsWith("#"));
  }

  const [fileUrl] = COPIED_FILE_TYPES;

  return item.types.includes(fileUrl) ? [await textOf(item, fileUrl)] : [];
};

/** The paths of the files on the clipboard, as copied in Explorer or Finder, in order; empty for a copy of anything else. */
export const copiedFilePaths = async (
  items: readonly ClipboardEntry[],
  windows = process.platform === "win32"
): Promise<readonly string[]> => {
  const perItem = await Promise.all(items.map(urlsOf));
  const urls = perItem.flat();
  const paths = urls.flatMap((url) => pathOf(url, windows) ?? []);

  return [...new Set(paths)];
};
