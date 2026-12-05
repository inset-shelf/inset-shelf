import type { ItemId, SectionId, ShelfItem, ShelfOp } from "@shared/shelf";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { focusRow, focusRowLater } from "./row-look";
import { selectionAfterRemoval } from "./selection";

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

/** A row that has the keyboard: on its circle, or anywhere else in it. */
export interface KeyboardSpot {
  readonly row: ItemId;
  readonly on: "check" | "row";
}

/** The row an element belongs to: the one it is in, or for an item's open menu, the item's (`menuOwner`). */
const rowOf = (
  element: EventTarget | null,
  menuOwner: ItemId | null
): string | null => {
  if (!(element instanceof Element)) {
    return null;
  }

  return element.closest("[role=menu]") === null
    ? (element.closest<HTMLElement>("[data-item-id]")?.dataset.itemId ?? null)
    : menuOwner;
};

/** Where the keyboard is among the rows shown, an item's open menu holding it for the item's row; null when it is outside them. */
const keyboardSpot = (
  shown: readonly ItemId[],
  menuOwner: ItemId | null
): KeyboardSpot | null => {
  const active = document.activeElement;
  const id = rowOf(active, menuOwner);
  const row = shown.find((each) => each === id);

  return active === null || row === undefined
    ? null
    : { on: active.matches("[data-row-check]") ? "check" : "row", row };
};

/** The list as a check-off or its Undo found it: the rows shown in order, which says where each item stood, the open item, the keyboard, and how many presses and focus moves the page had seen (`input`). */
export interface ListBefore {
  readonly shown: readonly ItemId[];
  readonly selected: ItemId | null;
  readonly keyboard: KeyboardSpot | null;
  readonly input: number;
}

/** Items checked off (`done`) or opened again, moving between their sections' open lists and Done rows. */
export interface DoneMove extends ListBefore {
  readonly ids: readonly ItemId[];
  readonly done: boolean;
}

/** Whether the shelf has every moved item where the move sends it: checked off, opened again, or gone. */
export const arrived = (move: DoneMove, items: readonly ShelfItem[]): boolean =>
  move.ids.every((id) => {
    const item = items.find((each) => each.id === id);

    return item === undefined || item.done === move.done;
  });

/** Where the open item and the keyboard go once moved rows have drawn. */
export interface Handoff {
  /** The item that opens in place of one folded away; undefined leaves the selection as it is. */
  readonly select: ItemId | null | undefined;
  /** A row's circle or body, a section's Done row, or null to leave the keyboard where it is. */
  readonly focus: KeyboardSpot | { readonly doneRow: SectionId } | null;
}

/**
 * Where the open item and the keyboard go after a move, given the rows shown
 * once it has drawn. An open item folded away hands its place to the next
 * row shown, as a deletion does. A moved row that had the keyboard keeps it
 * when it still shows; folded away, it hands the keyboard to the same place
 * in the next row, or to its Done row when no row is left. The keyboard
 * anywhere else stays where it is.
 */
export const handoff = (
  move: DoneMove,
  shownNow: readonly ItemId[],
  sectionOf: (id: ItemId) => SectionId | undefined
): Handoff => {
  const { keyboard, selected } = move;
  const left = move.shown.filter((id) => !shownNow.includes(id));
  const next = selectionAfterRemoval(move.shown, left);

  const select =
    selected !== null && left.includes(selected) ? next : undefined;

  if (keyboard === null || !move.ids.includes(keyboard.row)) {
    return { focus: null, select };
  }

  if (!left.includes(keyboard.row)) {
    return { focus: keyboard, select };
  }

  if (next !== null) {
    return { focus: { on: keyboard.on, row: next }, select };
  }

  const section = sectionOf(keyboard.row);

  return { focus: section === undefined ? null : { doneRow: section }, select };
};

/**
 * Each check-off's Undo, by the notice that offers it, read as the shelf is
 * when it is pressed. An item belongs to the check-off that last checked it:
 * opened again by hand, or checked off since by a newer one, it is out of
 * an older Undo's reach. A check-off left holding no item has no Undo:
 * `checked` and `opened` return those they emptied. A check-off's Undo is
 * offered once the shelf has drawn every item it holds checked (`drawn`),
 * so it never runs before main's view has them.
 */
export const useCompletions = (
  items: readonly ShelfItem[],
  apply: (op: ShelfOp) => void
) => {
  const latest = useRef(items);
  const owners = useRef(new Map<ItemId, string>());
  // Check-offs whose Undo waits for the shelf to draw their items checked, in the order they were made, each with its place on ⌘Z.
  const unoffered = useRef(new Map<string, number>());

  useLayoutEffect(() => {
    latest.current = items;
  });

  /** Takes items from the check-offs that held them; returns those left holding none. */
  const release = (ids: readonly ItemId[]): readonly string[] => {
    const from = new Set(ids.flatMap((id) => owners.current.get(id) ?? []));

    for (const id of ids) {
      owners.current.delete(id);
    }

    const holding = new Set(owners.current.values());
    const emptied = [...from].filter((completion) => !holding.has(completion));

    for (const completion of emptied) {
      unoffered.current.delete(completion);
    }

    return emptied;
  };

  return {
    /** A check-off made now, `seq` its place on ⌘Z; returns the check-offs left holding none. */
    checked: (
      completion: string,
      ids: readonly ItemId[],
      seq: number
    ): readonly string[] => {
      const emptied = release(ids);

      for (const id of ids) {
        owners.current.set(id, completion);
      }

      unoffered.current.set(completion, seq);

      return emptied;
    },
    /** The check-offs not yet offered whose items the shelf now draws all checked, each with them and its place on ⌘Z; each is returned once. */
    drawn: (): readonly {
      readonly completion: string;
      readonly items: readonly ShelfItem[];
      readonly seq: number;
    }[] => {
      const ready = [...unoffered.current].flatMap(([completion, seq]) => {
        const held = [...owners.current.values()].filter(
          (owner) => owner === completion
        ).length;

        const shown = latest.current.filter(
          (item) => item.done && owners.current.get(item.id) === completion
        );

        return shown.length === held ? [{ completion, items: shown, seq }] : [];
      });

      for (const { completion } of ready) {
        unoffered.current.delete(completion);
      }

      return ready;
    },
    /** Whether the check-off's Undo would open this item: it still holds it, checked. */
    holds: (completion: string, id: ItemId): boolean =>
      owners.current.get(id) === completion &&
      latest.current.some((item) => item.id === id && item.done),
    opened: release,
    /** Opens again the items the check-off still holds checked; returns them. */
    undo: (completion: string): readonly ItemId[] => {
      const reopened = latest.current.flatMap((item) =>
        item.done && owners.current.get(item.id) === completion ? [item.id] : []
      );

      for (const id of reopened) {
        owners.current.delete(id);
        apply({ id, type: "toggleDone" });
      }

      return reopened;
    },
  };
};

/** Gives the keyboard to the place a handoff names, and brings it into view; a row opening now takes it once it has drawn as open. */
const takeKeyboard = (
  focus: NonNullable<Handoff["focus"]>,
  opening: boolean
): void => {
  if ("doneRow" in focus) {
    document
      .querySelector<HTMLElement>(
        `[data-section-id="${focus.doneRow}"] [data-done-row]`
      )
      ?.focus({ preventScroll: true });
  } else if (focus.on === "row" && opening) {
    focusRowLater(focus.row);
  } else {
    const row = document.querySelector(`[data-item-id="${focus.row}"]`);

    if (focus.on === "row") {
      focusRow(row);
    } else {
      row
        ?.querySelector<HTMLElement>("[data-row-check]")
        ?.focus({ preventScroll: true });
    }
  }

  if (document.activeElement !== document.body) {
    document.activeElement?.scrollIntoView({ block: "nearest" });
  }
};

/** Where the keyboard goes once moved rows have drawn, the row it had, and the input seen when it had it. */
interface Landing {
  readonly focus: NonNullable<Handoff["focus"]>;
  readonly from: KeyboardSpot | null;
  readonly input: number;
  readonly reselected: boolean;
}

/**
 * Rows a check-off or its Undo moves (`move`), until the shelf has them
 * where they go: then picks let go of the rows folded away, and `handoff`
 * alone decides where the open item and the keyboard go. Details keep both.
 * `listBefore` reads the list as it stands, for an Undo pressed long after
 * the render that offered it. The keyboard comes back only to a row that
 * lost it as it folded: a press or focus move since, elsewhere than its row,
 * was the user taking it away.
 */
export const useDoneMoves = ({
  inDetails,
  items,
  menuOwner,
  select,
  selected,
  setPicked,
  shown,
}: {
  readonly items: readonly ShelfItem[];
  readonly shown: readonly ItemId[];
  readonly selected: ItemId | null;
  readonly inDetails: boolean;
  /** The item whose menu is open, which holds the keyboard for its row. */
  readonly menuOwner: () => ItemId | null;
  readonly select: (id: ItemId | null) => void;
  readonly setPicked: (
    update: (current: readonly ItemId[]) => readonly ItemId[]
  ) => void;
}) => {
  const standing = useRef({ menuOwner, selected, shown });

  // The last press or focus move, and the row it went to; a menu opened since is somewhere else, even its row's.
  const input = useRef<{ readonly seq: number; readonly row: string | null }>({
    row: null,
    seq: 0,
  });

  const [moving, setMoving] = useState<DoneMove | null>(null);
  const [landing, setLanding] = useState<Landing | null>(null);

  useLayoutEffect(() => {
    standing.current = { menuOwner, selected, shown };
  });

  useEffect(() => {
    const seen = (event: Event): void => {
      input.current = {
        row: rowOf(event.target, null),
        seq: input.current.seq + 1,
      };
    };

    document.addEventListener("pointerdown", seen, true);
    document.addEventListener("focusin", seen, true);

    return () => {
      document.removeEventListener("pointerdown", seen, true);
      document.removeEventListener("focusin", seen, true);
    };
  }, []);

  if (moving !== null && arrived(moving, items)) {
    setMoving(null);
    setPicked((current) => current.filter((id) => shown.includes(id)));

    const next = handoff(
      moving,
      shown,
      (id) => items.find((item) => item.id === id)?.sectionId
    );

    const reselected =
      !inDetails && next.select !== undefined && selected === moving.selected;

    if (reselected) {
      select(next.select);
    }

    if (!inDetails && next.focus !== null) {
      setLanding({
        focus: next.focus,
        from: moving.keyboard,
        input: moving.input,
        reselected,
      });
    }
  }

  // The keyboard lost with a row that moved comes back, also from the menu that held it for the row, and one that moved with its row stays in view; one the user took elsewhere since stays there.
  useLayoutEffect(() => {
    const active = document.activeElement;

    if (
      landing === null ||
      (input.current.seq > landing.input &&
        input.current.row !== landing.from?.row)
    ) {
      return;
    }

    if (
      active === null ||
      active === document.body ||
      active.closest("[role=menu]") !== null
    ) {
      takeKeyboard(landing.focus, landing.reselected);
    } else if (
      active.closest<HTMLElement>("[data-item-id]")?.dataset.itemId ===
      landing.from?.row
    ) {
      active.scrollIntoView({ block: "nearest" });
    }
  }, [landing]);

  return {
    listBefore: (): ListBefore => ({
      input: input.current.seq,
      keyboard: keyboardSpot(
        standing.current.shown,
        standing.current.menuOwner()
      ),
      selected: standing.current.selected,
      shown: standing.current.shown,
    }),
    move: setMoving,
  };
};
