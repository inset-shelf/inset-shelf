import path from "node:path";

import {
  isSafeFileName,
  withoutTrailingDotsAndSpaces,
} from "@shared/local-path";
import type { Attachment } from "@shared/shelf";

import { fitName, fitsRoom, hasRoom, NAME_ROOM, roomBeside } from "./name-fit";
import type { NameRoom } from "./name-fit";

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

/** `stem` then `extension` as a name that fits `room`, without the dots and spaces a cut with no extension after it leaves at its end. */
const fitted = (stem: string, extension: string, room: NameRoom): string =>
  withoutTrailingDotsAndSpaces(fitName(stem, extension, room));

/**
 * `stem` then `extension` as a name that fits `room` and that Windows saves:
 * one it keeps for a device takes "_" in front, and the stem gives up that
 * room. A cut that leaves nothing but dots and spaces is named "File", as a
 * stored file with no usable name is (safeFileName).
 */
const savedName = (stem: string, extension: string, room: NameRoom): string => {
  const named = fitted(stem, extension, room);

  if (named === "") {
    return "File";
  }

  return isSafeFileName(named)
    ? named
    : `_${fitted(stem, extension, roomBeside(room, "_"))}`;
};

/**
 * A picture's own name as the file it drags out as: as it is, spaces and
 * dots too, but for what no file name can hold. A space or dot at its end
 * stays, since ".png" (or the PNG's own spelling of it) comes after it. A
 * name Windows keeps for a device ("NUL", "con.backup") takes "_" in front,
 * as a stored file's name does (safeFileName). A name too long for `room`
 * is cut at the end of its stem: the "_" and the extension stay whole.
 */
export const ownFileName = (
  name: string,
  extension = ".png",
  room = NAME_ROOM
): string => savedName(fileSafe(name) || "Screen area", extension, room);

/**
 * A file's own name where `room` holds it, else cut at the end of its stem
 * as a picture's is. An extension that leaves the stem no room is cut as
 * part of it.
 */
const fileNameIn = (name: string, room: NameRoom): string => {
  if (fitsRoom(name, room)) {
    return name;
  }

  const extension = path.extname(name);
  const end = hasRoom(roomBeside(room, `_${extension}`)) ? extension : "";

  return savedName(name.slice(0, name.length - end.length), end, room);
};

/**
 * The file an item's picture or file drags and copies out as: a file under
 * its own name, a picture as a PNG after its name, each fitted to the room a
 * name has where the copy is staged.
 */
export const attachedFileName = (
  attachment: Attachment,
  room = NAME_ROOM
): string =>
  attachment.kind === "file"
    ? fileNameIn(attachment.file.name, room)
    : ownFileName(attachment.name, attachment.extension, room);
