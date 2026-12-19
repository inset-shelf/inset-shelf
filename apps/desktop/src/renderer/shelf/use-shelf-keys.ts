import { useEffect, useEffectEvent, useRef } from "react";

/** Plain keys for the item list; Copy, Undo and the rest come from the app's menu bar. */
export interface ShelfKeyActions {
  readonly move: ((offset: 1 | -1) => void) | null;
  /** Escape, layered: the shelf decides what it closes first. */
  readonly hide: () => void;
  /** → opens details, ← goes back to the list. */
  readonly forward: (() => void) | null;
  readonly back: (() => void) | null;
  readonly toggleDone: (() => void) | null;
  /** Return: details from the list; in details, edits the words. */
  readonly enter: (() => void) | null;
  readonly archive: (() => void) | null;
  /** 1–7 colour the selected items with the presets in menu order, 0 clears; null where nothing is selected, so the digit starts a note. */
  readonly colour: ((digit: number) => void) | null;
  /** 9 opens Custom Colour for a lone selected item or the item open in details. */
  readonly customColour?: (() => void) | null;
  readonly remove: (() => void) | null;
  /** Typing a character while the list has focus starts a note; null where nothing should start one. */
  readonly startNote: (() => void) | null;
}

export const isTextField = (target: EventTarget | null): boolean =>
  target instanceof HTMLTextAreaElement ||
  target instanceof HTMLInputElement ||
  (target instanceof HTMLElement && target.isContentEditable);

/** True when focus is in an editable field or text is highlighted, so Copy/Undo/Select All stay native. */
export const inTextContext = (): boolean =>
  isTextField(document.activeElement) ||
  window.getSelection()?.isCollapsed === false;

/** On Windows AltGr, which types # and @ on many layouts, arrives as Ctrl+Alt. */
export const commandKey = (event: KeyboardEvent): boolean =>
  event.metaKey || (event.ctrlKey && !event.getModifierState("AltGraph"));

const isPrintable = (event: KeyboardEvent): boolean =>
  event.key.length === 1 &&
  !commandKey(event) &&
  (!event.altKey || event.getModifierState("AltGraph"));

/**
 * A button, checkbox, link or disclosure inside a row: a step's checkbox, a window to
 * reopen, Details, ⋯. Return and Space press it, as anywhere else, and ⌫
 * never deletes the item from it. Only the buttons that stand for the row
 * itself (data-row-keys) keep Return to open details, Space to check off and ⌫ to
 * delete.
 */
const isInlineControl = (target: EventTarget | null): boolean => {
  const control =
    target instanceof Element
      ? target.closest<HTMLElement>(
          "button, a, summary, [role=checkbox], [role=button]"
        )
      : null;

  return control !== null && control.dataset.rowKeys === undefined;
};

/** The keys that act on the row, which an inline control keeps from it. */
const ROW_KEYS = new Set(["Enter", " ", "Backspace", "Delete"]);

/** ⌫ on a button, checkbox or link in a row: the shelf doesn't delete the item, so the keyboard stays in the row. */
export const leavesRowAlone = (event: KeyboardEvent): boolean =>
  (event.key === "Backspace" || event.key === "Delete") &&
  isInlineControl(event.target);

/** The open popover or dialog the keyboard is in, which keeps the menu bar's commands from the shelf's items. */
export const dialogWithFocus = (): Element | null =>
  document.activeElement?.closest("[role=dialog], [role=alertdialog]") ?? null;

/** An open menu, popover or dialog handles its own keys, typing included: Return presses, ↓ scrolls, A is just a key. */
const inLayer = (target: EventTarget | null): boolean =>
  target instanceof Element &&
  target.closest("[role=menu], [role=dialog], [role=alertdialog]") !== null;

/** ⋯ keeps the selection and picks for its menu without standing for them: A there leaves them alone. */
const keepsSelection = (target: EventTarget | null): boolean =>
  target instanceof Element &&
  target.closest("[data-keeps-selection]") !== null;

const actionFor = (
  event: KeyboardEvent,
  actions: ShelfKeyActions
): (() => void) | null => {
  if (isTextField(event.target) || inLayer(event.target) || commandKey(event)) {
    return null;
  }

  const { move } = actions;

  const plain = new Map<string, (() => void) | null>([
    [
      "ArrowDown",
      move === null
        ? null
        : () => {
            move(1);
          },
    ],
    [
      "ArrowUp",
      move === null
        ? null
        : () => {
            move(-1);
          },
    ],
    ["ArrowRight", actions.forward],
    ["ArrowLeft", actions.back],
    ["Escape", actions.hide],
    [" ", actions.toggleDone],
    ["Enter", actions.enter],
    ["Backspace", actions.remove],
    ["Delete", actions.remove],
  ]);

  if (ROW_KEYS.has(event.key) && isInlineControl(event.target)) {
    return null;
  }

  if (plain.has(event.key)) {
    return plain.get(event.key) ?? null;
  }

  // Plain "A" archives the selected item(s); when nothing is selected, or on ⋯, it falls through to start a note.
  if (
    !event.altKey &&
    event.key.toLowerCase() === "a" &&
    actions.archive !== null &&
    !keepsSelection(event.target)
  ) {
    return actions.archive;
  }

  // Plain digits colour the selected item(s), as the menu's Colour entries do.
  if (
    !event.altKey &&
    /^\d$/u.test(event.key) &&
    actions.colour !== null &&
    !keepsSelection(event.target)
  ) {
    const { colour, customColour } = actions;
    const digit = Number(event.key);

    return () => {
      if (digit === 9) {
        customColour?.();
      } else {
        colour(digit);
      }
    };
  }

  return isPrintable(event) ? actions.startNote : null;
};

/** In details Escape, ←, Return and A (archive) act; the list's own navigation keys wait until it is back. */
const detailsKeys = (actions: ShelfKeyActions): ShelfKeyActions => ({
  archive: actions.archive,
  back: actions.back,
  colour: actions.colour,
  customColour: actions.customColour,
  enter: actions.enter,
  forward: null,
  hide: actions.hide,
  move: null,
  remove: null,
  startNote: null,
  toggleDone: null,
});

export const useShelfKeys = (
  actions: ShelfKeyActions,
  inDetails: boolean
): void => {
  // A Space that acted, until it is let go, whatever keys come between: held down, it checks off one item, and its repeats and release press nothing the keyboard moved on to, such as a Done row or an open menu's entry.
  const spaceActed = useRef(false);

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing) {
      return;
    }

    const action = actionFor(
      event,
      inDetails ? detailsKeys(actions) : { ...actions, back: null }
    );

    if (action === null) {
      return;
    }

    // A printable key goes on into the note field, which takes focus first.
    if (inDetails || action !== actions.startNote) {
      event.preventDefault();
    }

    if (event.key === " ") {
      spaceActed.current = true;
    }

    action();
  });

  useEffect(() => {
    // In the capture phase: a held Space's repeats and release stop here, before an open menu's entries see them.
    const heldSpace = (event: KeyboardEvent): void => {
      if (event.key !== " ") {
        return;
      }

      if (event.type === "keydown" && !event.repeat) {
        spaceActed.current = false;
      } else if (spaceActed.current) {
        spaceActed.current = event.type === "keydown";
        event.preventDefault();
        event.stopPropagation();
      }
    };

    window.addEventListener("keydown", heldSpace, true);
    window.addEventListener("keyup", heldSpace, true);
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", heldSpace, true);
      window.removeEventListener("keyup", heldSpace, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);
};
