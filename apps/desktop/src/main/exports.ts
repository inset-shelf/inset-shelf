import { randomUUID } from "node:crypto";
import {
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { copyFile, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import type { Picture } from "@shared/shelf";
import { nativeImage } from "electron";
import type { NativeImage } from "electron";

import { containedPath } from "./contained-path";
import { nameRoomIn } from "./name-fit";
import type { NameRoom } from "./name-fit";
import { onDisk } from "./on-disk";
import { drawPinMarks } from "./pin-mark";
import { FsErrorSchema } from "./save-error";

export interface ExportedImage {
  readonly image: NativeImage;
  readonly png: Buffer;
}

/** The picture, scaled down to `longSideMax` pixels on its long side when it is larger. */
const fitted = (image: NativeImage, longSideMax: number): ExportedImage => {
  const { height, width } = image.getSize();

  if (Math.max(width, height) <= longSideMax) {
    return { image, png: image.toPNG() };
  }

  const smaller = image.resize(
    width >= height
      ? { quality: "best", width: longSideMax }
      : { height: longSideMax, quality: "best" }
  );

  return { image: smaller, png: smaller.toPNG() };
};

/** The saved PNG, with its numbered pins drawn on it. */
export const exportImage = (
  picture: Picture,
  file: string,
  longSideMax = Number.POSITIVE_INFINITY
): ExportedImage | null => {
  const saved = nativeImage.createFromPath(file);

  if (saved.isEmpty()) {
    return null;
  }

  if (picture.pins.length === 0) {
    return fitted(saved, longSideMax);
  }

  const { height, width } = saved.getSize();

  const marked = nativeImage.createFromBitmap(
    Buffer.from(
      drawPinMarks(
        { data: saved.toBitmap(), height, width },
        picture.pins,
        picture.image.pixelsPerDip
      )
    ),
    { height, width }
  );

  return fitted(marked, longSideMax);
};

/** Whether a file is in the folder `name` of the temporary folder, however its path is spelled, through any link. */
const within = (tempDir: string, name: string) => {
  // The same folder as the disk names it: macOS hands the app /var, a link to /private/var, and a drop or a paste can name either.
  const roots = [
    path.join(tempDir, name),
    path.join(realpathSync.native(tempDir), name),
  ];

  return (file: string): boolean => {
    const where = onDisk(file);

    return roots.some((each) => where.startsWith(`${each}${path.sep}`));
  };
};

const DRAGS = "Inset Shelf";
const CLIPBOARD = "Inset Shelf Clipboard";

/** Dragged copies wait here for the drop, which can finish after startDrag returns. */
export const createDragStaging = (
  tempDir: string,
  platform: NodeJS.Platform = process.platform
) => {
  const root = path.join(tempDir, DRAGS);

  /** The folder for an item and the file in it; both must stay inside the staging folder. */
  const target = (id: string, name: string) => {
    const folder = containedPath(root, id);
    const file = folder === null ? null : containedPath(folder, name);

    if (folder === null || file === null) {
      throw new Error("A dragged file's name leaves the staging folder.");
    }

    return { file, folder };
  };

  return {
    /** True for a file this staging wrote, however the drop spells its path, through any link, so a drag back onto the shelf is not added twice. */
    contains: within(tempDir, DRAGS),
    clear: (id?: string): void => {
      const folder = id === undefined ? root : containedPath(root, id);

      if (folder !== null) {
        rmSync(folder, { force: true, recursive: true });
      }
    },
    /** What a file's name must fit in to be staged for item `id`. */
    room: (id: string): NameRoom => nameRoomIn(path.join(root, id), platform),
    copy: (id: string, name: string, from: string): string => {
      const { file, folder } = target(id, name);

      mkdirSync(folder, { recursive: true });
      copyFileSync(from, file);

      return file;
    },
    write: (id: string, name: string, png: Uint8Array): string => {
      const { file, folder } = target(id, name);

      mkdirSync(folder, { recursive: true });
      writeFileSync(file, png);

      return file;
    },
  };
};

const ignore = (): void => undefined;

/** Removes a folder with nothing in it. One that holds a file stays: the user saved it beside a copy. */
const removeEmpty = (folder: string): void => {
  try {
    rmdirSync(folder);
  } catch (error) {
    const code = FsErrorSchema.safeParse(error).data?.code;

    if (code !== "ENOTEMPTY" && code !== "ENOENT") {
      throw error;
    }
  }
};

/** A folder that can't be removed now, a file in it still open in another app, goes with a later copy. */
const removeFolder = async (folder: string): Promise<void> => {
  await rm(folder, { force: true, recursive: true }).catch(ignore);
};

/**
 * Plain Copy stages an entry's pictures and files here for the clipboard,
 * off the main thread: an entry holds up to a dozen files of 200 MB each.
 * Each copy has a folder of its own, apart from the dragged copies, which
 * are cleared with their entry: the clipboard names a copy's files until a
 * later copy takes their place, through an annotation save, a removal and
 * quitting. A paste of them into another entry is no drag back, either.
 */
export const createClipboardStaging = (
  tempDir: string,
  platform: NodeJS.Platform = process.platform
) => {
  const root = path.join(tempDir, CLIPBOARD);
  // Copies still staging their files, by the order they started in.
  const staging = new Map<string, number>();
  let opened = 0;

  /**
   * The copy whose files the clipboard names: the last to start of those
   * that reached it, since none reaches it after a copy started later
   * (copy-gate.ts). The order they settle in doesn't count.
   */
  let named: { readonly folder: string; readonly started: number } | null =
    null;

  let swept = Promise.resolve();

  /** Removes every copy's folder, an earlier session's too, but the one the clipboard names and those still staging. */
  const sweep = async (): Promise<void> => {
    const folders = await readdir(root).catch(() => []);

    await Promise.all(
      folders
        .map((name) => path.join(root, name))
        .filter((folder) => folder !== named?.folder && !staging.has(folder))
        .map(removeFolder)
    );
  };

  return {
    /** True for a file this staging wrote, however the paste spells its path: no place to show a pasted file in, since a later copy removes it. */
    contains: within(tempDir, CLIPBOARD),
    /** A folder of its own for one copy's files. */
    open: (): string => {
      const folder = path.join(root, randomUUID());

      opened += 1;
      staging.set(folder, opened);

      return folder;
    },
    /** What a file's name must fit in to be staged in a copy's `folder`. */
    room: (folder: string): NameRoom => nameRoomIn(folder, platform),
    copy: async (folder: string, name: string, from: string) => {
      const file = path.join(folder, name);

      await mkdir(folder, { recursive: true });
      await copyFile(from, file);

      return file;
    },
    write: async (folder: string, name: string, png: Uint8Array) => {
      const file = path.join(folder, name);

      await mkdir(folder, { recursive: true });
      await writeFile(file, png);

      return file;
    },
    /**
     * The copy reached the clipboard, so the folders of the copies before it
     * go, one sweep at a time; or it never will, and its own files go. A copy
     * still staging keeps its files either way.
     */
    settle: async (folder: string, reached: boolean): Promise<void> => {
      const started = staging.get(folder) ?? 0;

      staging.delete(folder);

      if (!reached) {
        await removeFolder(folder);

        return;
      }

      if (started > (named?.started ?? 0)) {
        named = { folder, started };
      }

      swept = swept.then(sweep);
      await swept;
    },
  };
};

/**
 * The screenshot card's drags stage their copies here, apart from the
 * shelf's own, which are swept as a whole: an app a copy went to can save
 * the user's edit into it, or a file of theirs beside it, and those stay.
 */
export const createShotStaging = (tempDir: string) => {
  const root = path.join(tempDir, "Inset Shelf Screenshots");

  return {
    /** Writes `png` as `name` into the drag's own folder, and returns the file; both must stay inside the staging folder. */
    write: (folder: string, name: string, png: Uint8Array): string => {
      const into = containedPath(root, folder);
      const file = into === null ? null : containedPath(into, name);

      if (into === null || file === null) {
        throw new Error("A dragged file's name leaves the staging folder.");
      }

      mkdirSync(into, { recursive: true });
      writeFileSync(file, png);

      return file;
    },
    /** Removes a copy, and its folder once nothing else is in it. */
    remove: (file: string): void => {
      rmSync(file, { force: true });
      removeEmpty(path.dirname(file));
    },
  };
};

const OPENED = "Inset Shelf Opened";

/** Ends the name of the note beside an opening's folder that says which file in it the shelf wrote. */
const RECORD = ".name";

type RemoveFile = (file: string) => void;

const removeFile: RemoveFile = (file) => {
  rmSync(file, { force: true });
};

const namesIn = (folder: string): string[] => {
  try {
    return readdirSync(folder);
  } catch {
    return [];
  }
};

/**
 * What can't be removed now stays for a later cleanup, at its entry's
 * removal, at quit or at the next start: Windows keeps a file another app
 * has open, and neither quitting nor starting waits for that app.
 */
const attempt = (remove: () => void): void => {
  try {
    remove();
  } catch {
    // The copy keeps its note, which a later cleanup reads.
  }
};

/** Removes the copy a note names and its folder once nothing else is in it, then the note. */
const removeCopy = (record: string, remove: RemoveFile): void => {
  const folder = record.slice(0, -RECORD.length);
  const file = containedPath(folder, readFileSync(record, "utf-8"));

  if (file !== null) {
    remove(file);
  }

  removeEmpty(folder);
  rmSync(record, { force: true });
};

const clearEntry = (folder: string, remove: RemoveFile): void => {
  for (const name of namesIn(folder)) {
    if (name.endsWith(RECORD)) {
      attempt(() => {
        removeCopy(path.join(folder, name), remove);
      });
    }
  }

  attempt(() => {
    removeEmpty(folder);
  });
};

/**
 * A double click opens an attached file from a named copy here, apart from
 * the dragged copies, which are swept as a whole: the app a copy opens in
 * can save a document of the user's beside it, and that stays. Each opening
 * has a folder of its own under its entry's, so a second writes over no
 * copy an app holds open. A note beside the folder names the one file in it
 * the shelf wrote, so a later start still knows it from the user's.
 * `remove` takes a file off the disk: a test's refuses one, as Windows does.
 */
export const createOpenedStaging = (
  tempDir: string,
  remove: RemoveFile = removeFile
) => {
  const root = path.join(tempDir, OPENED);

  return {
    /** True for a file in an opening's folder, the shelf's copy or one saved beside it, however its path is spelled. */
    contains: within(tempDir, OPENED),
    /** One entry's copies, or with no entry every copy, an earlier session's too. */
    clear: (id?: string): void => {
      for (const name of id === undefined ? namesIn(root) : [id]) {
        const entry = containedPath(root, name);

        if (entry !== null) {
          clearEntry(entry, remove);
        }
      }
    },
    copy: (id: string, name: string, from: string): string => {
      const entry = containedPath(root, id);
      const folder = entry === null ? null : path.join(entry, randomUUID());
      const file = folder === null ? null : containedPath(folder, name);

      if (folder === null || file === null) {
        throw new Error("An opened file's name leaves the staging folder.");
      }

      mkdirSync(folder, { recursive: true });
      writeFileSync(`${folder}${RECORD}`, name);
      copyFileSync(from, file);

      return file;
    },
  };
};
