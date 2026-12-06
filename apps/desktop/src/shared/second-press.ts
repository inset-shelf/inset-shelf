/**
 * The capture keys' second press (issue #167): the first press on a selection
 * saves it at once and shows a receipt that never takes the keyboard; pressed
 * again while the receipt shows, they open Quick Capture on what was saved.
 * The screenshot card shows without the keyboard too: the keys add it, and
 * pressed again write a note on it.
 */

/** How long the receipt shows, and how long the capture keys pressed again open what it saved. */
export const RECEIPT_MS = 4000;

/** What is on screen as the capture keys are pressed. */
export interface TapScene {
  /** The receipt still shows the item the keys just saved. */
  readonly receipt: boolean;
  /** The screenshot card shows, without the keyboard. */
  readonly card: boolean;
}

/**
 * What the keys do before anything reads the selection, which would copy
 * again: open what the receipt names, add the card, or read the selection.
 */
export type FirstMove = "editReceipt" | "addCard" | "readSelection";

export const firstMove = ({ card, receipt }: TapScene): FirstMove => {
  if (receipt) {
    return "editReceipt";
  }

  return card ? "addCard" : "readSelection";
};

/** The receipt's quiet line: how to add to what it saved, with the capture keys as this system writes them. */
export const receiptHint = (keys: string): string => `${keys} add a note`;
