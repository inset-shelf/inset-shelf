/** The longest name a folder takes, in bytes: macOS's limit, and inside the 255 characters Windows gives one. */
const NAME_MAX_BYTES = 255;

/**
 * The longest path Windows takes where long paths are off, as on most PCs,
 * in the UTF-16 units it counts: File Explorer lands no file whose path is
 * longer, and says nothing.
 */
const WINDOWS_PATH_MAX_UNITS = 259;

/** A name keeps this many characters where the folder's own path leaves it fewer; its path is then too long for File Explorer. */
const NAME_MIN_UNITS = 16;

/** What a name has to fit in: the bytes a folder gives one name, and the UTF-16 units the folder's path leaves it on Windows. */
export interface NameRoom {
  readonly bytes: number;
  readonly units: number;
}

/** A folder's own limit for a name, wherever the folder is. */
export const NAME_ROOM: NameRoom = {
  bytes: NAME_MAX_BYTES,
  units: Number.POSITIVE_INFINITY,
};

/** The room a file's name has in `folder`: on Windows the whole path counts too. */
export const nameRoomIn = (
  folder: string,
  platform: NodeJS.Platform = process.platform
): NameRoom =>
  platform === "win32"
    ? {
        bytes: NAME_MAX_BYTES,
        units: Math.max(
          WINDOWS_PATH_MAX_UNITS - folder.length - 1,
          NAME_MIN_UNITS
        ),
      }
    : NAME_ROOM;

/** The room left once `text` has its place in the name. */
export const roomBeside = (room: NameRoom, text: string): NameRoom => ({
  bytes: room.bytes - Buffer.byteLength(text),
  units: room.units - text.length,
});

/** Whether the room holds a character at all. */
export const hasRoom = (room: NameRoom): boolean =>
  room.bytes > 0 && room.units > 0;

export const fitsRoom = (name: string, room: NameRoom): boolean =>
  Buffer.byteLength(name) <= room.bytes && name.length <= room.units;

const characters = new Intl.Segmenter();

/** As much of `stem` as `room` holds, cut between whole characters. */
export const cutTo = (stem: string, room: NameRoom): string => {
  let kept = "";

  for (const { segment } of characters.segment(stem)) {
    if (!fitsRoom(kept + segment, room)) {
      break;
    }

    kept += segment;
  }

  return kept;
};

/** `stem` then `end` as one name that fits `room`: the stem is cut to fit, the end stays whole. */
export const fitName = (stem: string, end: string, room = NAME_ROOM): string =>
  `${cutTo(stem, roomBeside(room, end))}${end}`;
