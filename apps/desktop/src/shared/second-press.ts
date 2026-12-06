/**
 * The capture keys' second press (issue #167): the first press on a selection
 * saves it at once and shows a receipt that never takes the keyboard; pressed
 * again while the receipt shows, they open Quick Capture on what was saved.
 * The screenshot card shows alone, without the keyboard: the keys open its
 * note pane, which then takes the keyboard.
 */

/** How long the receipt shows, and how long the capture keys pressed again open what it saved. */
export const RECEIPT_MS = 4000;

/** What is on screen as the capture keys are pressed. */
export interface TapScene {
  /** The receipt still shows the item the keys just saved. */
  readonly receipt: boolean;
  /** The screenshot card shows, alone and without the keyboard. */
  readonly card: boolean;
}

/**
 * What the keys do before anything reads the selection, which would copy
 * again: open what the receipt names, open the card's note, or read the selection.
 */
export type FirstMove = "editReceipt" | "writeOnCard" | "readSelection";

export const firstMove = ({ card, receipt }: TapScene): FirstMove => {
  if (receipt) {
    return "editReceipt";
  }

  return card ? "writeOnCard" : "readSelection";
};

/** The receipt's quiet line: how to add to what it saved, with the capture keys as this system writes them. */
export const receiptHint = (keys: string): string => `${keys} add a note`;
