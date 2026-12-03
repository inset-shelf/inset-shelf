import { z } from "zod";

import { PATH_MAX } from "./code-place";

/**
 * How a path is written, read from its start: a Mac's from "/", Windows'
 * from a drive (C:\) or a network share (\\server\share). Only Windows
 * splits at "\": on a Mac it can be part of a name.
 */
type PathForm = "mac" | "windows";

const WINDOWS_START = /^(?:[A-Za-z]:[\\/]|\\\\)/u;

const formOf = (path: string): PathForm | null => {
  if (WINDOWS_START.test(path)) {
    return "windows";
  }

  return path.startsWith("/") ? "mac" : null;
};

const SEPARATORS: Readonly<Record<PathForm, RegExp>> = {
  mac: /\//u,
  windows: /[\\/]/u,
};

/** Half of a character pair on its own: read by code point, only an unpaired one is a surrogate. */
const HALF_A_PAIR = /\p{Surrogate}/u;

/** A whole path from a root, with no step back or in place, and well-formed text with no NUL. */
const isOriginPath = (path: string): boolean => {
  const form = formOf(path);

  return (
    form !== null &&
    !HALF_A_PAIR.test(path) &&
    !path.includes("\0") &&
    !path.split(SEPARATORS[form]).some((step) => step === "." || step === "..")
  );
};

/** Where a file entry's file was when it was added. One that reads odd is left out: it never costs the entry. */
export const OriginSchema = z
  .string()
  .min(1)
  .max(PATH_MAX)
  .refine(isOriginPath);

/** The names a path steps through, split as its own system splits it: a "\" in a Mac's folder name starts no new step. */
export const pathSteps = (path: string): readonly string[] =>
  path.split(SEPARATORS[formOf(path) ?? "windows"]);

/** Where the last separator is, the one before the file's name. */
const lastSeparator = (origin: string): number =>
  formOf(origin) === "windows"
    ? Math.max(origin.lastIndexOf("\\"), origin.lastIndexOf("/"))
    : origin.lastIndexOf("/");

/** The folder the file was in; a drive's or a disk's root keeps its separator (C:\, /). */
export const originFolder = (origin: string): string => {
  const at = lastSeparator(origin);
  const folder = origin.slice(0, at);

  return folder === "" || /^[A-Za-z]:$/u.test(folder)
    ? origin.slice(0, at + 1)
    : folder;
};

/** The file's name, the last part of its path. */
export const originName = (origin: string): string =>
  origin.slice(lastSeparator(origin) + 1);

/**
 * A path written from the home folder as "~" (~/Projects on a Mac,
 * ~\Documents on Windows), so it never names the user; else as it is. Names
 * compare composed, as a Mac's disk does, which hands over either spelling of
 * an accent. Windows tells no capitals apart in a path, a Mac's names here do.
 */
export const shownPath = (path: string, home: string | null): string => {
  const form = formOf(path);
  const root = (home ?? "").replace(/[\\/]+$/u, "").normalize("NFC");

  if (form === null || root === "" || formOf(root) !== form) {
    return path;
  }

  const composed = path.normalize("NFC");

  const fold = (text: string) =>
    form === "windows" ? text.toLowerCase() : text;

  const inHome =
    fold(composed.slice(0, root.length)) === fold(root) &&
    (composed.length === root.length ||
      SEPARATORS[form].test(composed.charAt(root.length)));

  return inHome ? `~${composed.slice(root.length)}` : path;
};

/** The folder the file was in, written from home as `shownPath` writes it. */
export const shownFolder = (origin: string, home: string | null): string =>
  shownPath(originFolder(origin), home);

/** What shows a file in its folder, named for the app that does it. */
export const showFileAction = (mac: boolean): string =>
  mac ? "Show in Finder" : "Show in File Explorer";
