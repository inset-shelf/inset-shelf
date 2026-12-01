import type { ArchiveCommand } from "@shared/contracts";

export type ArchiveKeyAction =
  | { readonly kind: "command"; readonly command: ArchiveCommand }
  /** Collapses the open card, else clears the search, else closes the window. */
  | { readonly kind: "escape" }
  | { readonly kind: "step"; readonly offset: 1 | -1 }
  | { readonly kind: "delete" }
  /** A letter typed on the list goes to the search field. */
  | { readonly kind: "search" };

export interface ArchiveKeyEvent {
  readonly key: string;
  readonly altKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  readonly defaultPrevented: boolean;
  readonly isComposing: boolean;
  readonly altGraph: boolean;
}

export interface ArchiveKeyState {
  readonly isMac: boolean;
  /** Focus is in an input/textarea/contenteditable field. */
  readonly inTextField: boolean;
  /** Focus is in a text field or text is selected, so Copy and Undo stay native. */
  readonly inTextContext: boolean;
  readonly inOverlay: boolean;
  /** A card has focus or is open, for ⌫ to act on. */
  readonly hasTarget: boolean;
}

/** Ctrl's commands on Windows, where the app menu's accelerators don't reach this window. */
const WINDOWS_COMMANDS = new Map<string, ArchiveCommand["kind"]>([
  ["c", "copy"],
  ["z", "undo"],
]);

const commandAction = (
  event: ArchiveKeyEvent,
  state: ArchiveKeyState
): ArchiveKeyAction | null => {
  const lower = event.key.toLowerCase();

  if (lower === "f") {
    return { command: { kind: "find" }, kind: "command" };
  }

  if (state.isMac || state.inTextContext) {
    return null;
  }

  const mapped = WINDOWS_COMMANDS.get(lower);

  return mapped === undefined
    ? null
    : { command: { kind: mapped }, kind: "command" };
};

const plainKeyAction = (
  event: ArchiveKeyEvent,
  state: ArchiveKeyState
): ArchiveKeyAction | null => {
  if (event.key === "Escape") {
    return { kind: "escape" };
  }

  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    return { kind: "step", offset: event.key === "ArrowDown" ? 1 : -1 };
  }

  if (event.key === "Backspace" || event.key === "Delete") {
    return state.hasTarget ? { kind: "delete" } : null;
  }

  // Space presses the focused card, as on any button.
  return event.key.length === 1 && event.key !== " " && !event.altKey
    ? { kind: "search" }
    : null;
};

/**
 * The Archive window's keys: the action to run, or null when the browser or
 * the app menu owns the key. A key held with ⌘ (Ctrl elsewhere) is handled
 * here or left alone, never taken for a plain key such as ⌫.
 */
export const archiveKeyAction = (
  event: ArchiveKeyEvent,
  state: ArchiveKeyState
): ArchiveKeyAction | null => {
  if (event.defaultPrevented || event.isComposing) {
    return null;
  }

  const command = state.isMac ? event.metaKey : event.ctrlKey;

  if (command && !event.altKey && !event.shiftKey) {
    return commandAction(event, state);
  }

  const modified = event.metaKey || (event.ctrlKey && !event.altGraph);

  if (modified || state.inTextField || state.inOverlay) {
    return null;
  }

  return plainKeyAction(event, state);
};
