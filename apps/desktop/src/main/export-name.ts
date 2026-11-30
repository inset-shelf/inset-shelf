import type { AttachedImage } from "@shared/shelf";

const FIRST_PRINTABLE = 0x20;

/** Characters a file name can't hold on macOS or Windows, besides control characters. */
const UNSAFE_FILE_CHARS = /[\\/:*?"<>|]/gu;

/** `text` without control characters, and with each character a file name can't hold replaced. */
const fileSafe = (text: string): string =>
  Array.from(text, (char) =>
    (char.codePointAt(0) ?? 0) < FIRST_PRINTABLE ? "" : char
  )
    .join("")
    .replaceAll(UNSAFE_FILE_CHARS, "-");

const pngNamed = (base: string, extension = ".png"): string =>
  `${base === "" ? "Screen area" : base}${extension}`;

/**
 * A picture's own name as the file it drags out as: as it is, spaces, dots
 * and length too, but for what no file name can hold. A space or dot at its
 * end stays, since ".png" (or the PNG's own spelling of it) comes after it.
 */
export const ownFileName = (name: string, extension?: string): string =>
  pngNamed(fileSafe(name), extension);

/** The file a picture attached to an item drags out as. */
export const attachedFileName = (attachment: AttachedImage): string =>
  ownFileName(attachment.name, attachment.extension);
