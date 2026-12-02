import { stat } from "node:fs/promises";

import { originFolder, originName, pathSteps } from "@shared/file-origin";
import { isLocalAbsolutePath } from "@shared/local-path";

import { FsErrorSchema } from "./save-error";

/** What is at a path: a file, a folder, nothing, or what the disk won't say. */
export type Found = "file" | "folder" | "gone" | "unsure";

/** What showing a file entry's file asks of the system; main passes Electron's. */
export interface ShowSystem {
  readonly foundAt: (at: string) => Promise<Found>;
  /** Shows a file or folder selected in the folder that holds it: never opens or runs it. */
  readonly reveal: (file: string) => void;
  /** Opens a folder; resolves to why it couldn't, or "" when it did. */
  readonly openFolder: (folder: string) => Promise<string>;
  readonly notify: (message: string) => void;
}

/** The errors that mean nothing is at a path, as against one the system won't say about. */
const NOTHING_THERE = new Set(["ENOENT", "ENOTDIR"]);

/**
 * What is at `at`. Plain `stat` touches nothing new: the file was read at
 * this path when it was added, and its folder holds it.
 */
export const foundAt = async (
  at: string,
  look: (at: string) => Promise<{
    readonly isFile: () => boolean;
    readonly isDirectory: () => boolean;
  }> = stat
): Promise<Found> => {
  try {
    const entry = await look(at);

    if (entry.isFile()) {
      return "file";
    }

    return entry.isDirectory() ? "folder" : "gone";
  } catch (error) {
    const code = FsErrorSchema.safeParse(error).data?.code ?? "";

    return NOTHING_THERE.has(code) ? "gone" : "unsure";
  }
};

/**
 * A folder that is a Mac app, or sits inside one, split as its own system
 * splits it: opening it would launch the app, so it is only ever shown.
 */
const inAppBundle = (folder: string): boolean =>
  pathSteps(folder).some((part) => /\.app$/iu.test(part));

/**
 * Shows a file entry's file in Finder or File Explorer, at the path it was
 * added from. Where the disk won't say, the file is shown all the same. A
 * file that has moved opens its folder, and the shelf says why; a folder that
 * is an app, or is inside one, is shown instead. With the folder gone too,
 * nothing opens and the shelf says so. A network path shows nothing, and
 * the shelf says so: the system would reach the share to show it.
 */
export const showFile = async (
  origin: string,
  system: ShowSystem
): Promise<void> => {
  if (!isLocalAbsolutePath(origin)) {
    system.notify("Inset only shows files on this computer");

    return;
  }

  const name = originName(origin);
  const file = await system.foundAt(origin);

  if (file === "file" || file === "unsure") {
    system.reveal(origin);

    return;
  }

  const folder = originFolder(origin);
  const holder = await system.foundAt(folder);

  if (holder !== "folder" && holder !== "unsure") {
    system.notify(`${name} and its folder are no longer at this path`);

    return;
  }

  if (inAppBundle(folder)) {
    system.notify(
      `${name} is no longer at this path, so Inset shows its folder`
    );
    system.reveal(folder);

    return;
  }

  system.notify(`${name} is no longer at this path, so Inset opens its folder`);

  if ((await system.openFolder(folder)) !== "") {
    system.notify(`Couldn’t open the folder ${name} was in`);
  }
};
