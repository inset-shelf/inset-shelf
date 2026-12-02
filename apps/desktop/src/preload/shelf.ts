import { shelfContract } from "@shared/contracts";
import type { AttachResult } from "@shared/contracts";
import { methodChannel } from "@shared/ipc";
import type { ItemId } from "@shared/shelf";
import { contextBridge, ipcRenderer, webUtils } from "electron";

import { exposeContract } from "./expose";
import { sendLocal } from "./local-files";

/** Methods main serves that the page must not be able to call by name. */
const HIDDEN_METHODS = ["addFiles", "addFilesTo"] as const;

exposeContract(shelfContract, HIDDEN_METHODS);

const isAttachResult = (value: unknown): value is AttachResult =>
  value instanceof Object &&
  "attached" in value &&
  Array.isArray(value.attached) &&
  "message" in value &&
  (value.message === null || typeof value.message === "string");

/** The file's path on disk; "" when it has none, such as an image copied from a page. */
const pathOf = (file: File): string => {
  try {
    return webUtils.getPathForFile(file);
  } catch {
    return "";
  }
};

/**
 * Files dropped or pasted into the shelf, or onto one item. The page hands
 * over File objects, never path strings: only the preload can turn a File
 * into its path (webUtils.getPathForFile, which answers only for a file that
 * exists on disk, such as one the user dropped), and only here is that path
 * sent to main. The renderer is sandboxed and sees nothing but this bridge,
 * so a compromised page cannot name an arbitrary path; the best it can do is
 * re-submit File objects it was given. Main still checks each path.
 *
 * A file on a network share never reaches main: it comes back by name in
 * `refused` (local-files.ts). Each resolves to null only when none of the
 * files has a path (an image copied from a page), so the page can fall back
 * to the image's bytes.
 */
contextBridge.exposeInMainWorld("insetFiles", {
  add: async (files: readonly File[]) =>
    await sendLocal({
      files: [...files],
      pathOf,
      send: async (paths) => {
        const result: unknown = await ipcRenderer.invoke(
          methodChannel(shelfContract, "addFiles"),
          paths
        );

        return {
          count: paths.length,
          ok: result instanceof Object && "ok" in result && result.ok === true,
        };
      },
      unsent: { count: 0, ok: false },
    }),
  addTo: async (id: ItemId, files: readonly File[]) =>
    await sendLocal<File, AttachResult>({
      files: [...files],
      pathOf,
      send: async (paths) => {
        const result: unknown = await ipcRenderer.invoke(
          methodChannel(shelfContract, "addFilesTo"),
          { id, paths }
        );

        return isAttachResult(result)
          ? result
          : { attached: [], message: "The files couldn’t be attached." };
      },
      unsent: { attached: [], message: null },
    }),
});

/**
 * Whether this is a development run, so the page treats T3 Code's dev links
 * (t3code-dev://) as app links like main does (allowDevAppLinks).
 */
contextBridge.exposeInMainWorld(
  "insetDev",
  process.argv.includes("--inset-dev")
);
