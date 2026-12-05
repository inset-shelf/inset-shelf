import type { MouseEvent } from "react";

import { EDITING_CUE } from "@/components/ui/textarea";

import type { MenuAnchor } from "./menus";
import { leavesRowAlone } from "./use-shelf-keys";

// How a row's parts read and answer alike: the row (item-row.tsx) and the note under its picture or file (note.tsx).

/** A row's words, read or edited: the same type either way, so starting an edit moves nothing. */
export const WORDS = "text-sm leading-snug break-words";

export const DONE = "text-muted-foreground line-through";

/** An entry's name read in place of the words it has none of, dimmed as a stand-in, as the editor's placeholder reads it (styles.css). */
export const STAND_IN = "text-muted-foreground/70 hover:text-muted-foreground";

/** The box words edit in where they are read: the field radius and inset details' fields have (textarea.tsx IN_PLACE), reaching out past the words by that inset on every side, so nothing moves or wraps anew. */
export const REACH =
  "-mx-1.5 -my-1 w-[calc(100%+0.75rem)] rounded-md px-1.5 py-1";

/** Words being typed in where they are read, in the row's text or details': the cue, in the box they rest in. */
export const EDITING = `${REACH} ${EDITING_CUE}`;

/** A right-click on any part of an item opens its menu at the pointer. */
export const contextMenuAt =
  (open: (anchor: MenuAnchor) => void) =>
  (event: MouseEvent): void => {
    event.preventDefault();
    open({
      align: "start",
      height: 0,
      width: 0,
      x: event.clientX,
      y: event.clientY,
    });
  };

const focusSearch = (): void => {
  document
    .querySelector<HTMLElement>("[data-search-field]")
    ?.focus({ preventScroll: true });
};

/** Keys that only move the keyboard or change the next key: they don't act on the row. */
const PASSING_KEYS = new Set(["Tab", "Shift", "Control", "Alt", "Meta"]);

/** The row whose removal would drop the keyboard; a newer one takes its place. */
let watching: AbortController | null = null;

/**
 * Gives the keyboard to the search if `row` leaves the page while focus is
 * still in it: main's view of an edit can arrive after the row took the
 * keyboard, and take the row out of the search's results. Watching ends
 * when focus or a press moves outside the row, or at a key that acts, such
 * as Delete on the row, which then looks after the keyboard itself. Delete
 * on Show details leaves the row alone, so the watch goes on.
 */
const searchIfRowLeaves = (row: Element): void => {
  watching?.abort();

  const current = new AbortController();

  watching = current;

  const stop = (): void => {
    current.abort();
  };

  const observer = new MutationObserver(() => {
    if (row.isConnected) {
      return;
    }

    stop();

    if (
      document.activeElement === null ||
      document.activeElement === document.body
    ) {
      focusSearch();
    }
  });

  current.signal.addEventListener("abort", () => {
    observer.disconnect();
  });
  observer.observe(document.body, { childList: true, subtree: true });

  for (const type of ["focusin", "pointerdown"]) {
    document.addEventListener(
      type,
      (event) => {
        if (!(event.target instanceof Node && row.contains(event.target))) {
          stop();
        }
      },
      { capture: true, signal: current.signal }
    );
  }

  document.addEventListener(
    "keydown",
    (event) => {
      if (!(PASSING_KEYS.has(event.key) || leavesRowAlone(event))) {
        stop();
      }
    },
    { capture: true, signal: current.signal }
  );
};

/** A command that acts on the row, as a key that acts does, looks after the keyboard itself: the watch on the row ends. */
export const endRowWatch = (): void => {
  watching?.abort();
};

/**
 * Focus on an item's row itself, where Return opens details, Space checks off and ⌫
 * deletes. False when the row is gone or hidden. The row can leave the
 * search's results after it took the keyboard (`searchIfRowLeaves`).
 * `byKey` says a key sent the keyboard here, so the row shows that it has
 * it: the browser shows it by itself only after a key pressed without ⌘ or
 * Ctrl, which ⌘↩ is not.
 */
export const focusRow = (row: Element | null, byKey = false): boolean => {
  const target =
    row?.querySelector<HTMLElement>("[data-row-keys]") ??
    row?.querySelector<HTMLElement>("[data-details-button]") ??
    null;

  target?.focus({ preventScroll: true, ...(byKey && { focusVisible: true }) });

  const focused = target !== null && document.activeElement === target;

  if (focused && row !== null) {
    searchIfRowLeaves(row);
  }

  return focused;
};

/** The frame that gives a row the keyboard; a newer handoff takes its place. */
let handoff = 0;

/**
 * `focusRow` on the item's row a frame on, once the selected row has drawn
 * its own keyboard target. The row takes the keyboard only if it is still
 * where it was, or nowhere because its row has left: a Tab or click before
 * that frame keeps it where it went, and only the last key's row takes it.
 */
export const focusRowLater = (id: string): void => {
  const from = document.activeElement;

  cancelAnimationFrame(handoff);
  handoff = requestAnimationFrame(() => {
    const active = document.activeElement;

    if (active === from || active === null || active === document.body) {
      focusRow(document.querySelector(`[data-item-id="${id}"]`));
    }
  });
};

/**
 * Focus on the row, else on the search field: an edit can take away the
 * row's match, and the search is where the keyboard was before the results.
 */
export const focusRowOrSearch = (row: Element | null, byKey = false): void => {
  if (!focusRow(row, byKey)) {
    focusSearch();
  }
};

/**
 * `focusRowOrSearch` a frame on, once the field that had the keyboard is
 * gone, and only if nothing took the keyboard meanwhile: a Tab or click
 * before that frame keeps it where it went. A key ended the field's edit.
 */
export const focusRowOrSearchLater = (row: Element | null): void => {
  const from = document.activeElement;

  requestAnimationFrame(() => {
    const now = document.activeElement;

    if (now === null || now === document.body || now === from) {
      focusRowOrSearch(row, true);
    }
  });
};
