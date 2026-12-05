import type { DetailField } from "@shared/contracts";
import { attachmentIn } from "@shared/entry";
import { withPinLabel, withStepBack } from "@shared/shelf";
import type { ItemId, ShelfDoc, ShelfItem, ShelfOp } from "@shared/shelf";
import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { toast } from "sonner";

import type { DetailsUndo, FieldRequest, StepsReset } from "./details-view";
import { focusRowOrSearch } from "./row-look";

/** Removals and label edits in details that ⌘Z can still put back. */
const UNDO_DEPTH = 20;

let lastSeq = 0;

/** A new number for each request, so asking for the same field twice still counts. */
const nextSeq = (): number => {
  lastSeq += 1;

  return lastSeq;
};

let lastUndo = 0;

/** Numbers every Undo details and the shelf offer in the order they were made, so ⌘Z takes back the newest first. */
export const nextUndoSeq = (): number => {
  lastUndo += 1;

  return lastUndo;
};

export interface Details {
  /** The item whose details are pushed over the list, if any. */
  readonly item: ShelfItem | undefined;
  readonly request: FieldRequest | null;
  readonly stepsReset: StepsReset | null;
  /** Pushes details for an item, remembering where the list was; a field shortcut opens that field. */
  readonly open: (id: ItemId, field?: DetailField) => void;
  /**
   * Back to the list, with the list where it was and the row focused: the
   * one details showed, or the item `to` the list goes to instead, unless
   * that item already has the keyboard. Does nothing when details are closed.
   */
  readonly close: (to?: ItemId) => void;
  /** A field shortcut while details are open. */
  readonly requestField: (field: DetailField) => void;
  readonly pushUndo: (undo: DetailsUndo) => void;
  /** Where what `undo` puts back next falls among every Undo (nextUndoSeq); null when there is nothing. */
  readonly lastUndo: () => number | null;
  /** ⌘Z in details: the last removed step, window or attachment, or a pin's last label, comes back; false when there is none. */
  readonly undo: () => boolean;
  /** Discard changes put the item back as saved: nothing removed before can come back. */
  readonly forgetUndo: () => void;
}

/** Puts a pin's label back as it was, on the item's own picture or an attached one. */
const undoPinLabel = (
  apply: (op: ShelfOp) => void,
  id: ItemId,
  item: ShelfItem | undefined,
  undo: Extract<DetailsUndo, { readonly kind: "pinLabel" }>
): void => {
  const attached = attachmentIn(item, undo.attachmentId);

  if (attached?.kind === "image") {
    apply({
      attachmentId: attached.id,
      id,
      pins: withPinLabel(attached.pins, undo.index, undo.label),
      type: "setAttachmentPins",
    });
  }
};

/** Level 2: which item's details show, the field asked for, and what ⌘Z can put back there. */
export const useDetails = ({
  apply,
  doc,
  listRef,
}: {
  readonly doc: ShelfDoc;
  readonly listRef: RefObject<HTMLElement | null>;
  readonly apply: (op: ShelfOp) => void;
}): Details => {
  const [id, setId] = useState<ItemId | null>(null);
  const [request, setRequest] = useState<FieldRequest | null>(null);
  const [stepsReset, setStepsReset] = useState<StepsReset | null>(null);

  // Refs, not state: a toast's Undo runs long after the render that made it.
  const undoable = useRef<
    readonly { readonly entry: DetailsUndo; readonly seq: number }[]
  >([]);

  const openId = useRef<ItemId | null>(null);
  const listScroll = useRef(0);
  const item = doc.items.find((candidate) => candidate.id === id);
  // The steps as they are now, for an Undo pressed in a toast long after this render.
  const currentItem = useRef(item);

  useEffect(() => {
    currentItem.current = item;
  }, [item]);

  // An item deleted while its details are open takes them with it.
  if (id !== null && item === undefined) {
    setId(null);
  }

  return {
    close: (to) => {
      if (id === null) {
        return;
      }

      openId.current = null;
      undoable.current = [];
      // Its Undo can't reach details once they are closed.
      toast.dismiss("details-undo");
      setId(null);
      setRequest(null);
      requestAnimationFrame(() => {
        if (listRef.current !== null) {
          listRef.current.scrollTop = listScroll.current;
        }

        // Back on the row itself, so Return opens details and Space checks off again; on the search when an edit took the row out of its results.
        const row = document.querySelector(`[data-item-id="${to ?? id}"]`);

        if (to !== undefined) {
          row?.scrollIntoView({ block: "nearest" });
        }

        if (
          to === undefined ||
          row?.contains(document.activeElement) !== true
        ) {
          focusRowOrSearch(row);
        }
      });
    },
    forgetUndo: () => {
      undoable.current = [];
      toast.dismiss("details-undo");
    },
    item,
    lastUndo: () => undoable.current.at(-1)?.seq ?? null,
    open: (next, field) => {
      listScroll.current = listRef.current?.scrollTop ?? 0;

      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }

      // The word a double-click selected stays behind in the list, where Copy would take it instead of the item.
      window.getSelection()?.removeAllRanges();
      openId.current = next;
      undoable.current = [];
      setStepsReset(null);
      setRequest(field === undefined ? null : { field, seq: nextSeq() });
      setId(next);
    },
    pushUndo: (entry) => {
      undoable.current = [
        ...undoable.current,
        { entry, seq: nextUndoSeq() },
      ].slice(-UNDO_DEPTH);
    },
    request,
    requestField: (field) => {
      setRequest({ field, seq: nextSeq() });
    },
    stepsReset,
    undo: () => {
      const last = undoable.current.at(-1)?.entry;
      const itemId = openId.current;

      if (itemId === null || last === undefined) {
        return false;
      }

      undoable.current = undoable.current.slice(0, -1);

      const { current } = currentItem;

      if (last.kind === "step") {
        const steps = withStepBack(current?.steps ?? [], last);

        apply({ id: itemId, steps: [...steps], type: "setSteps" });
        setStepsReset({ seq: nextSeq(), steps });
      } else if (last.kind === "pinLabel") {
        undoPinLabel(apply, itemId, current, last);
      } else if (last.kind === "attachment") {
        apply({
          attachmentId: last.attachmentId,
          id: itemId,
          type: "restoreAttachment",
        });
      } else {
        apply({ id: itemId, type: "restoreWindow", windowId: last.windowId });
      }

      return true;
    },
  };
};
