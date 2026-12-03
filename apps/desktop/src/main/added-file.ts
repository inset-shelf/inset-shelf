import path from "node:path";

import { safeFileName } from "@shared/local-path";

import { fitName, NAME_ROOM, roomBeside } from "./name-fit";

/** Pictures are kept as pictures, shown in the shelf; anything else is kept as a file. */
const IMAGE_EXTENSIONS = new Set([
  "bmp",
  "gif",
  "heic",
  "jpeg",
  "jpg",
  "png",
  "tif",
  "tiff",
  "webp",
]);

const SAFE_EXTENSION = /^[a-z0-9]{1,8}$/u;

/** Files over this size are refused rather than copied into the shelf. */
export const ADDED_FILE_MAX_BYTES = 200 * 1024 * 1024;

export interface AddedFile {
  readonly kind: "image" | "file";
  /** Lower-case, safe for a stored name; "bin" when the name has none. */
  readonly extension: string;
  readonly name: string;
}

/**
 * The name the shelf keeps for an added file (safeFileName), its extension
 * whole. A name Windows keeps for a device takes "_" in front, which pushes
 * a name of the longest length past the cap and would cost the extension its
 * end (".PN"): the stem gives up that room instead.
 */
const keptName = (name: string): string => {
  const kept = safeFileName(name);
  const extension = path.extname(name);

  return path.extname(kept).length === extension.length
    ? kept
    : safeFileName(
        fitName(
          name.slice(0, name.length - extension.length),
          extension,
          roomBeside(NAME_ROOM, "_")
        )
      );
};

export const classifyAddedFile = (filePath: string): AddedFile => {
  const name = path.basename(filePath);
  const raw = path.extname(name).slice(1).toLowerCase();
  const extension = SAFE_EXTENSION.test(raw) ? raw : "bin";

  return {
    extension,
    kind: IMAGE_EXTENSIONS.has(extension) ? "image" : "file",
    name: keptName(name),
  };
};

/** How adding went: what came of it, and why each file that couldn't be added wasn't. */
export interface AddedNotice {
  readonly headline: string;
  readonly reasons: readonly string[];
  readonly tone: "done" | "failed";
}

/** The notice's words as the toast says them: what came of it, then each reason. */
export const noticeText = (notice: AddedNotice): string =>
  [notice.headline, ...notice.reasons].join(" ");

/** What the notice says once files or pictures dropped or pasted on the shelf were added as items: done only when every one was. */
export const addedNotice = (
  added: number,
  tried: number,
  problems: readonly string[],
  noun: "file" | "picture"
): AddedNotice => {
  if (added === tried && problems.length === 0) {
    return {
      headline: added === 1 ? `Added 1 ${noun}` : `Added ${added} ${noun}s`,
      reasons: [],
      tone: "done",
    };
  }

  return {
    headline:
      added === 0 ? "Nothing was added." : `Added ${added} of ${tried}.`,
    reasons: problems,
    tone: "failed",
  };
};
