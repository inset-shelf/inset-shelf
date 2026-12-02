import type { PillEvent } from "@shared/pill";
import type { ItemId } from "@shared/shelf";

import type { WriteResult } from "./shelf-store";

export const NOT_ADDED = "That couldn’t be added to the shelf.";

/**
 * What the notice says for something Quick Capture saved while the shelf is
 * hidden, once the disk holds it or couldn't. Only a written item reads
 * “Saved to …” and links to it. A refused write says why: the item is still
 * on the shelf, where the banner offers Retry.
 */
export const savedNotice = async ({
  item,
  title,
  written,
}: {
  /** Null when the shelf took no item. */
  readonly item: ItemId | null;
  readonly title: string;
  /** Ends once the disk holds the shelf with the item on it, or couldn't take it. */
  readonly written: Promise<WriteResult>;
}): Promise<Extract<PillEvent, { readonly type: "notified" }>> => {
  if (item === null) {
    return { title: NOT_ADDED, tone: "failed", type: "notified" };
  }

  const result = await written;

  return result.ok
    ? { item, title, tone: "done", type: "notified" }
    : { title: result.message, tone: "failed", type: "notified" };
};
