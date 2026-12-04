import { isAppChord, pressesAccelerator } from "@shared/menus";
import type { KeyboardEvent } from "react";

import { isMac } from "@/shared/platform";

/** A field the keys type into, where they are the field's own: ⌘V pastes there. */
const isEditable = (target: EventTarget): boolean =>
  target instanceof HTMLInputElement ||
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLElement && target.isContentEditable);

/**
 * Keys inside any open menu, read in the capture phase before the menu
 * library sees them. A key an entry shows runs that entry, whichever one is
 * highlighted. Any other app shortcut stops here, so it never reaches the
 * list, the open entry or the menu bar. Return, Space, the arrows, Esc and
 * typing go on to the menu, which moves and chooses with them.
 */
export const answerMenuKey = (event: KeyboardEvent<HTMLElement>): void => {
  if (
    event.isPropagationStopped() ||
    event.nativeEvent.isComposing ||
    isEditable(event.target)
  ) {
    return;
  }

  const shown = event.repeat
    ? undefined
    : [
        ...event.currentTarget.querySelectorAll<HTMLElement>(
          "[data-accelerator]"
        ),
      ].find(
        (entry) =>
          entry.dataset.disabled === undefined &&
          pressesAccelerator(event, entry.dataset.accelerator ?? "", isMac)
      );

  if (shown !== undefined) {
    event.preventDefault();
    event.stopPropagation();
    shown.click();

    return;
  }

  if (isAppChord(event, isMac)) {
    event.preventDefault();
    event.stopPropagation();
  }
};

let openMenus = 0;
let typing = 0;
let reported = false;
let onChange: ((open: boolean) => void) | null = null;

/** Tells main only when what it should do changes: a field typed in takes the keys an open menu holds back. */
const report = (): void => {
  const open = openMenus > 0 && typing === 0;

  if (open !== reported) {
    reported = open;
    onChange?.(open);
  }
};

/**
 * Tells main when the first menu opens and the last one closes, so it holds
 * back its own keys meanwhile. A menu closes when the window loses focus
 * (Radix), which is also when main forgets it.
 */
export const onMenusOpen = (listener: (open: boolean) => void): void => {
  onChange = listener;
};

/** Calls `change` once, however often the returned function is called. */
const counted = (change: (by: number) => void): (() => void) => {
  let held = true;

  change(1);

  return () => {
    if (held) {
      held = false;
      change(-1);
    }
  };
};

/** A menu is open until the returned function is called. */
export const holdMenuOpen = (): (() => void) =>
  counted((by) => {
    openMenus += by;
    report();
  });

/**
 * A text field shows in an open menu until the returned function is called.
 * Meanwhile main runs its keys as with no menu open, so ⌘V, ⌘C, ⌘A and ⌘Z
 * edit the field as they would anywhere else.
 */
export const holdFieldInMenu = (): (() => void) =>
  counted((by) => {
    typing += by;
    report();
  });
