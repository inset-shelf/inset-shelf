import { noticeText } from "./added-file";
import type { AddedNotice } from "./added-file";
import type { SelectionResult } from "./selection";

/** What Double Shift tells the user when the clipboard didn't go as planned, or null. */
export const selectionProblem = (result: SelectionResult): string | null => {
  // The clipboard holds what the user copied in Inset, as they left it.
  if (result.kind === "superseded") {
    return null;
  }

  if (result.kind === "unverified") {
    if (result.which === "original") {
      return "Inset couldn't check the clipboard for passwords, so it left it alone and copied nothing. Try again in a moment.";
    }

    return result.restored
      ? "Inset couldn't check that selection for passwords, so it wasn’t captured."
      : "Inset couldn't check that selection for passwords, so it wasn’t captured. The clipboard couldn’t be put back, so it may still hold the selection.";
  }

  if (result.kind === "concealed") {
    if (result.which === "original") {
      return "The clipboard holds something marked private, such as a password, so Inset left it alone and copied nothing. Try again once it has cleared.";
    }

    return result.restored
      ? "That selection is marked private, such as a password, so it wasn’t captured."
      : "That selection is marked private, such as a password, so it wasn’t captured. The clipboard couldn’t be put back, so it may still hold the private selection.";
  }

  if (result.kind === "moved") {
    return "You switched to another window before Inset could copy the selection, so it copied nothing. Try again.";
  }

  if (result.kind === "unreadable") {
    return "Inset can't read the clipboard. Copy something else, then try again.";
  }

  if (result.unchecked) {
    return "Another app kept the clipboard busy, so Inset couldn't check it was put back after copying your selection.";
  }

  if (!result.restored) {
    return result.kind === "busy"
      ? "Another app kept the clipboard busy, so your selection wasn't copied and the clipboard couldn't be put back."
      : "The clipboard could not be put back after copying your selection.";
  }

  return result.kind === "busy"
    ? "Another app was using the clipboard, so your selection wasn't copied. Try again."
    : null;
};

/**
 * Whether the selection couldn't be read off the clipboard. Double Shift then opens Quick Capture empty, as
 * for no selection, and says why: a shortcut that did nothing would look dead.
 */
export const selectionUnread = (
  result: SelectionResult
): result is Extract<
  SelectionResult,
  { readonly kind: "busy" | "unreadable" }
> => result.kind === "busy" || result.kind === "unreadable";

/**
 * Quick Capture's own line for a selection it couldn't read: a notice beside
 * the pointer sits under the window, on Windows even when sent after it came
 * forward. It opens empty with the line (`onOpen`). One already open comes
 * forward and shows the line in the page it has (`inPlace`): opening again
 * would start the page over, and lose its draft.
 */
export const captureLine = (
  result: SelectionResult,
  captureOpen: boolean
): {
  readonly line: string;
  readonly shown: "inPlace" | "onOpen";
} | null => {
  const line = selectionUnread(result) ? selectionProblem(result) : null;

  return line === null
    ? null
    : { line, shown: captureOpen ? "inPlace" : "onOpen" };
};

/**
 * The shelf's banner after a Double Shift: the problem while the shelf shows
 * it. A hidden shelf gets none, as a notice or Quick Capture says it, so no
 * banner from an earlier tap is waiting when the shelf opens.
 */
export const selectionBanner = (
  result: SelectionResult,
  shelfVisible: boolean
): string | null => (shelfVisible ? selectionProblem(result) : null);

/**
 * The banner a Double Shift leaves: its own problem, else the banner that
 * shows (`current`), cleared only when it is the one an earlier tap set
 * (`earlier`). A banner from elsewhere, as the one about a recovered shelf
 * or a screenshot that couldn't be saved, stays until the user closes it.
 */
export const bannerAfter = (
  own: string | null,
  current: string | null,
  earlier: string | null
): string | null => own ?? (current === earlier ? null : current);

/**
 * The notice that carries the clipboard problem to the user where they are.
 * The shelf's banner shows it only while the shelf is open; a hidden shelf
 * would keep it out of sight behind the capture's own notice (`shown`). Sent
 * after that notice, it is the one left showing, so it says a failed one's
 * headline first and each file's reason last: a failed toast shows two
 * lines, which the reasons of a few files would fill.
 */
export const warningToUser = (
  result: SelectionResult,
  shelfVisible: boolean,
  shown: AddedNotice | null = null
): { readonly message: string; readonly tone: "failed" } | null => {
  const message = selectionProblem(result);

  if (message === null || shelfVisible) {
    return null;
  }

  return {
    message:
      shown?.tone === "failed"
        ? noticeText({ ...shown, headline: `${shown.headline} ${message}` })
        : message,
    tone: "failed",
  };
};
