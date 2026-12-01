import { itemsConcealed } from "./clipboard-privacy";
import type { ClipboardSequence, MarkedItem } from "./clipboard-privacy";

/** A screenshot copied to the clipboard holds a PNG and nothing else; an image copied from an app brings more. */
const SCREENSHOT_TYPES = new Set(["public.png", "public.tiff"]);

export const isScreenshotClipboard = (types: readonly string[]): boolean =>
  types.includes("public.png") &&
  types.every((type) => SCREENSHOT_TYPES.has(type));

/**
 * The PNG of the screenshot the clipboard watcher saw at change count `expected`, or null. Electron lists the
 * formats at once but fetches the PNG from the clipboard as it is when asked for, so a password manager's
 * copy made in between could be read under the screenshot's list. The change counter must be `expected`
 * before the list and still `expected` after the PNG: the classification, the private-mark check and the
 * image are then one and the same copy. A counter that moved or can't be read drops the image.
 */
export const readScreenshotPng = async (
  expected: number,
  read: () => Promise<readonly MarkedItem[]>,
  sequence: ClipboardSequence,
  /** Only a copy that holds the picture and nothing else: an image copied from an app brings more (HTML, text). */
  pictureOnly = false
): Promise<Blob | null> => {
  const at = async (): Promise<number | null> =>
    await sequence().catch(() => null);

  if ((await at()) !== expected) {
    return null;
  }

  const items = await read();

  if (await itemsConcealed(items)) {
    return null;
  }

  const item = items.find((candidate) => candidate.types.includes("image/png"));

  if (
    pictureOnly &&
    !items.every((candidate) =>
      candidate.types.every((type) => type === "image/png")
    )
  ) {
    return null;
  }

  if (item === undefined) {
    return null;
  }

  const png = await item.getType("image/png");

  return png instanceof Blob && (await at()) === expected ? png : null;
};
