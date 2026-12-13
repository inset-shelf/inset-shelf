import { codeEditor, openAddress } from "@shared/code-editors";
import type { CodeEditor } from "@shared/code-editors";
import {
  fellBackMessage,
  fileName,
  goneMessage,
  isCapturedText,
} from "@shared/code-place";
import type { CodePlace } from "@shared/code-place";
import { isLocalAbsolutePath } from "@shared/local-path";
import type { ShelfItem } from "@shared/shelf";

import type { QuietDisk } from "./quiet-disk";

/** What opening a code place asks of the system; main passes Electron's. */
export interface CodeSystem {
  /** Whether the file is on a network share mounted here, told without asking the file or its volume (src/main/network-mounts.ts). */
  readonly onNetwork: (file: string) => Promise<boolean>;
  /** Whether the file is still at its path, as far as Inset may look. */
  readonly fileIsThere: (file: string) => Promise<boolean>;
  /** The line `captured` begins on in `file` now, when it is there once (src/main/code-line.ts); else null. */
  readonly lineOf: (file: string, captured: string) => Promise<number | null>;
  /** Whether an app on this computer takes the address's scheme. */
  readonly registered: (address: string) => boolean;
  /** Opens an address `openAddress` built, in the app that registered its scheme. */
  readonly open: (address: string) => Promise<void>;
  /** Brings forward the app that registered the address's scheme, opening nothing in it: the editor's row gives an address of its scheme alone. */
  readonly bringForward: (address: string) => Promise<void>;
  /** Shows the file in its folder: never opens or runs it. */
  readonly reveal: (file: string) => void;
  readonly notify: (message: string) => void;
}

/** Edits on the shelf leave the original selection in place. Typed notes have no selection. */
export const wordsToFind = (
  item: Pick<ShelfItem, "captured" | "text"> | undefined
): string | null => (item === undefined ? null : (item.captured ?? item.text));

/** What the shelf says when a code item's file is on a mounted network share, which a path alone does not show before the click. */
const networkMessage = (place: CodePlace): string =>
  `${fileName(place)} is on a network drive, and Inset opens only files on this computer`;

const lineToOpen = async (
  place: CodePlace,
  text: string | null,
  system: CodeSystem
): Promise<number | null> => {
  if (text === null || !isCapturedText(place, text)) {
    return null;
  }

  try {
    return await system.lineOf(place.file, text);
  } catch {
    return null;
  }
};

/**
 * Open the local file in its registered editor. Jump to a line only if the
 * original words match once. If the editor cannot open the file, reveal it
 * in its folder. If the file has gone, notify the user and bring the editor forward.
 */
export const openCode = async (
  app: string | null,
  place: CodePlace,
  text: string | null,
  editors: readonly CodeEditor[],
  system: CodeSystem
): Promise<void> => {
  const editor = codeEditor(app, editors);

  if (
    app === null ||
    editor === undefined ||
    !isLocalAbsolutePath(place.file)
  ) {
    return;
  }

  if (await system.onNetwork(place.file)) {
    system.notify(networkMessage(place));

    return;
  }

  const built = openAddress(editor, place, null);
  const address = built !== null && system.registered(built) ? built : null;

  if (!(await system.fileIsThere(place.file))) {
    system.notify(goneMessage(place));

    // Its scheme alone, which opens no file: one no address could open is brought forward too.
    const scheme = editor.open?.scheme;

    if (scheme !== undefined && system.registered(scheme)) {
      try {
        await system.bringForward(scheme);
      } catch {
        // The shelf has said the file is gone; an editor that won't come forward changes nothing.
      }
    }

    return;
  }

  if (address !== null) {
    const line = await lineToOpen(place, text, system);

    try {
      await system.open(openAddress(editor, place, line) ?? address);

      return;
    } catch {
      // The system refused, or the editor went between the look and the open: the file is still shown.
    }
  }

  if (built !== null) {
    system.notify(fellBackMessage(place, app));
  }

  system.reveal(place.file);
};

/**
 * Whether a file is at `file`. Only a path that holds nothing, or something
 * other than a file, is gone. Where Inset may not look (src/main/quiet-disk.ts),
 * or the disk won't say, the editor is left to try.
 */
export const fileIsThere = async (
  file: string,
  disk: QuietDisk
): Promise<boolean> => {
  const looked = await disk.find(file);

  return (
    looked.kind === "unsure" ||
    (looked.kind === "there" && looked.entry.isFile())
  );
};
