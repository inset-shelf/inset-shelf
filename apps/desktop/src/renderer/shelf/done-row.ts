import type { ItemId, ShelfItem, ShelfOp } from "@shared/shelf";
import { useLayoutEffect, useRef } from "react";

/** One section's items as the list shows them: the open ones, then the checked ones under its Done row. Where each is kept doesn't change. */
export interface SectionRows {
  readonly open: readonly ShelfItem[];
  readonly done: readonly ShelfItem[];
  /** The checked items show under the Done row: it is expanded, or a search shows its matches. */
  readonly doneShown: boolean;
}

export const sectionRows = (
  items: readonly ShelfItem[],
  expanded: boolean,
  searching: boolean
): SectionRows => ({
  done: items.filter((item) => item.done),
  doneShown: expanded || searching,
  open: items.filter((item) => !item.done),
});

/** The rows a section shows, in order: what ↑ and ↓ walk, ⌘A picks and ⇧-click spans. */
export const shownRows = (rows: SectionRows): readonly ShelfItem[] =>
  rows.doneShown ? [...rows.open, ...rows.done] : rows.open;

/**
 * Opens checked items again for an Undo pressed long after the render that
 * offered it: only those still checked as the shelf is then, since a check
 * toggles.
 */
export const useReopen = (
  items: readonly ShelfItem[],
  apply: (op: ShelfOp) => void
): ((ids: readonly ItemId[]) => void) => {
  const latest = useRef(items);

  useLayoutEffect(() => {
    latest.current = items;
  });

  return (ids) => {
    for (const item of latest.current) {
      if (item.done && ids.includes(item.id)) {
        apply({ id: item.id, type: "toggleDone" });
      }
    }
  };
};
