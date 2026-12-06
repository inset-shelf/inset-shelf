/**
 * Prototype Quick Capture styles (issue #167), picked in Settings › Capture.
 * "current" is the shipped behaviour; A, B and C keep the keyboard in the
 * user's app after a capture. Every decision about which style does what is
 * here, so it is tested without Electron.
 */
export const CAPTURE_STYLES = ["current", "a", "b", "c"] as const;

export type CaptureStyle = (typeof CAPTURE_STYLES)[number];

/** The prototype styles: those that share the redesigned panel. */
export type PrototypeStyle = Exclude<CaptureStyle, "current">;

export const CAPTURE_STYLE_LABELS: Readonly<Record<CaptureStyle, string>> = {
  a: "A · Saved, keep going",
  b: "B · Quiet panel",
  c: "C · Tap to save, hold to write",
  current: "Current",
};

export const isCaptureStyle = (value: string): value is CaptureStyle =>
  CAPTURE_STYLES.some((style) => style === value);

export const isPrototype = (style: CaptureStyle): style is PrototypeStyle =>
  style !== "current";

/** A: how long the receipt shows, and how long the capture keys pressed again edit what it saved. */
export const RECEIPT_MS = 4000;

/** B: how long the quiet panel and the quiet screenshot card wait before they save themselves. */
export const QUIET_MS = 3000;

/** C: how long the second press of the capture modifier is held before it means "write". */
export const HOLD_MS = 450;

/** A double tap of the capture keys, or (C only) a tap then a held press. */
export type TapIntent = "tap" | "hold";

/** What is on screen as the capture keys are pressed, for a prototype style. */
export interface TapScene {
  readonly style: PrototypeStyle;
  readonly intent: TapIntent;
  /** A's receipt still shows the item it just saved. */
  readonly receipt: boolean;
  /** Quick Capture shows without the keyboard (B's quiet panel). */
  readonly quietCapture: boolean;
  /** The screenshot card shows without the keyboard. */
  readonly card: boolean;
}

/**
 * What the keys do before anything reads the selection, which would copy
 * again: edit what the receipt names, give the keyboard to what shows
 * quietly, add the card, or read the selection.
 */
export type FirstMove =
  | "editReceipt"
  | "captureKeyboard"
  | "addCard"
  | "cardKeyboard"
  | "readSelection";

export const firstMove = (scene: TapScene): FirstMove => {
  if (scene.receipt && scene.style === "a") {
    return "editReceipt";
  }

  if (scene.quietCapture) {
    return "captureKeyboard";
  }

  if (scene.card) {
    if (scene.style === "b" || scene.intent === "hold") {
      return "cardKeyboard";
    }

    return "addCard";
  }

  return "readSelection";
};

/**
 * Once a selection was read: save it at once with a receipt, show the quiet
 * panel that saves itself, or open Quick Capture with the keyboard. With
 * nothing selected the user asked to write, so it always opens with it.
 */
export type WithSelection = "saveNow" | "showQuiet" | "openFocused";

export const withSelection = (
  style: PrototypeStyle,
  intent: TapIntent
): WithSelection => {
  if (intent === "hold") {
    return "openFocused";
  }

  return style === "b" ? "showQuiet" : "saveNow";
};

/** What the receipt says: for A how to add to it, which fits the pill only without the section; for C where it went. */
export const receiptTitle = (
  style: PrototypeStyle,
  sectionName: string,
  keys: string
): string =>
  style === "a" ? `Saved · ${keys} to add a note` : `Saved to ${sectionName}`;
