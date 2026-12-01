import { captureContract } from "@shared/contracts";
import { methodChannel } from "@shared/ipc";
import { isLocalAbsolutePath } from "@shared/local-path";
import { contextBridge, ipcRenderer, webUtils } from "electron";

import { exposeContract } from "./expose";

/** Methods main serves that the page must not be able to call by name. */
const HIDDEN_METHODS = ["addFiles"] as const;

exposeContract(captureContract, HIDDEN_METHODS);

/**
 * Files dropped into Quick Capture. Same security boundary as preload/shelf.ts:
 * only the preload resolves paths via webUtils.getPathForFile and main re-checks them.
 */
contextBridge.exposeInMainWorld("insetFiles", {
  add: async (
    files: readonly File[]
  ): Promise<{ readonly count: number; readonly ok: boolean } | null> => {
    const paths = [...files]
      .slice(0, 50)
      .flatMap((file) => {
        try {
          return [webUtils.getPathForFile(file)];
        } catch {
          return [];
        }
      })
      .filter((found) => found !== "" && isLocalAbsolutePath(found));

    if (paths.length === 0) {
      return null;
    }

    const result: unknown = await ipcRenderer.invoke(
      methodChannel(captureContract, "addFiles"),
      paths
    );

    return {
      count: paths.length,
      ok: result instanceof Object && "ok" in result && result.ok === true,
    };
  },
});

contextBridge.exposeInMainWorld(
  "insetDev",
  process.argv.includes("--inset-dev")
);
