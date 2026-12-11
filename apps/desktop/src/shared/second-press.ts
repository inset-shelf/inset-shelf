/**
 * "Write a note on the last capture" (issue #167, direction D). Without keys, the capture keys open
 * Quick Capture as they always did. With keys, the capture keys save the selection at once and a
 * receipt shows, leaving the keyboard in the app in front; the second key, pressed while it shows,
 * opens Quick Capture on what was saved.
 */

/** How long the receipt shows, and how long the second key writes on what it saved. */
export const RECEIPT_MS = 3500;

/** The receipt's quiet words after where it went: the second key as this system writes it, and what it does. */
export const receiptHint = (keys: string): string => `${keys} Add note`;
