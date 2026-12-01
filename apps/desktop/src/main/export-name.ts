import { isSafeFileName } from "@shared/local-path";
import type { Attachment } from "@shared/shelf";

const FIRST_PRINTABLE = 0x20;
const DELETE = 0x7f;

const printable = (char: string): boolean => {
  const code = char.codePointAt(0) ?? 0;

  return code >= FIRST_PRINTABLE && code !== DELETE;
};

/** Characters a file name can't hold on macOS or Windows, besides control characters. */
const UNSAFE_FILE_CHARS = /[\\/:*?"<>|]/gu;

/** `text` without control characters, and with each character a file name can't hold replaced. */
const fileSafe = (text: string): string =>
  Array.from(text, (char) => (printable(char) ? char : ""))
    .join("")
    .replaceAll(UNSAFE_FILE_CHARS, "-");

const pngNamed = (base: string, extension = ".png"): string =>
  `${base === "" ? "Screen area" : base}${extension}`;

/**
 * A picture's own name as the file it drags out as: as it is, spaces, dots
 * and length too, but for what no file name can hold. A space or dot at its
 * end stays, since ".png" (or the PNG's own spelling of it) comes after it.
 * A name Windows keeps for a device ("NUL", "con.backup") takes "_" in front,
 * as a stored file's name does (safeFileName).
 */
export const ownFileName = (name: string, extension?: string): string => {
  const named = pngNamed(fileSafe(name), extension);

  return isSafeFileName(named) ? named : `_${named}`;
};

/** The file an item's picture or file drags and copies out as: a file under its own name, a picture as a PNG after its name. */
export const attachedFileName = (attachment: Attachment): string =>
  attachment.kind === "file"
    ? attachment.file.name
    : ownFileName(attachment.name, attachment.extension);
