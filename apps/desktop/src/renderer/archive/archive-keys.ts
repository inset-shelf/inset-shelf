import type { ArchiveCommand } from "@shared/contracts";
import type { ItemId } from "@shared/shelf";

export type ArchiveKeyAction =
  | { readonly kind: "command"; readonly command: ArchiveCommand }
  | { readonly kind: "clearPicked" }
  | { readonly kind: "close" }
  | { readonly kind: "step"; readonly offset: 1 | -1 }
  | { readonly kind: "restore" }
  | { readonly kind: "delete" };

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
  /** Focus is in a text field or text is currently selected, so Copy/Select All/Undo stay native. */
  readonly inTextContext: boolean;
  readonly inOverlay: boolean;
  readonly hasPicked: boolean;
  readonly hasTargets: boolean;
}

/** The picks the list shows: a search or section filter can hide some of them. */
export const visiblePicks = (
  picked: readonly ItemId[],
  ids: readonly ItemId[]
): readonly ItemId[] => picked.filter((id) => ids.includes(id));

/**
 * Keeps the single-selection highlight valid when the filtered list or
 * multi-selection changes. `picked` is what the list shows (visiblePicks):
 * a single pick left after ⌘-clicking the others away is the selection.
 */
export const resolveSelectedId = (
  picked: readonly ItemId[],
  selectedId: ItemId | null,
  ids: readonly ItemId[]
): ItemId | null => {
  if (picked.length > 1) {
    return null;
  }

  const [only] = picked;

  if (only !== undefined) {
    return only;
  }

  if (selectedId !== null && ids.includes(selectedId)) {
    return selectedId;
  }

  return ids[0] ?? null;
};

const hasCommandModifier = (event: ArchiveKeyEvent): boolean =>
  event.metaKey || (event.ctrlKey && !event.altGraph);

const WINDOWS_COMMAND_MAP = new Map<string, ArchiveCommand["kind"]>([
  ["a", "selectAll"],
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

  const mapped = WINDOWS_COMMAND_MAP.get(lower);

  return mapped === undefined
    ? null
    : { command: { kind: mapped }, kind: "command" };
};

const plainKeyAction = (
  event: ArchiveKeyEvent,
  state: ArchiveKeyState
): ArchiveKeyAction | null => {
  if (event.key === "Escape") {
    return state.hasPicked ? { kind: "clearPicked" } : { kind: "close" };
  }

  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    return { kind: "step", offset: event.key === "ArrowDown" ? 1 : -1 };
  }

  if (!state.hasTargets) {
    return null;
  }

  if (!event.altKey && event.key.toLowerCase() === "a") {
    return { kind: "restore" };
  }

  return event.key === "Backspace" || event.key === "Delete"
    ? { kind: "delete" }
    : null;
};

/**
 * Pure key router for the Archive window.
 *
 * Returns the action to run, or `null` when the browser or app menu owns the key.
 * Any command-modified key (`Cmd` on macOS, `Ctrl` on Windows/Linux) is either
 * handled here or ignored—never allowed to fall through to plain keys like `A` or `Backspace`.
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

  if (hasCommandModifier(event) || state.inTextField || state.inOverlay) {
    return null;
  }

  return plainKeyAction(event, state);
};
