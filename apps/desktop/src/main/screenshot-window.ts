import type { ScreenshotView } from "@shared/contracts";
import {
  cardOnlyBounds,
  placeShotCard,
  rect,
  SCREENSHOT_CARD_WIDTH_DIP,
  SCREENSHOT_COMPOSER_WIDTH_DIP,
  SCREENSHOT_MIN_HEIGHT_DIP,
  SCREENSHOT_PAD_DIP,
  SCREENSHOT_PANE_GAP_DIP,
  screenshotCardHeight,
} from "@shared/geometry";
import type { Rect } from "@shared/geometry";
import { app, BrowserWindow, screen } from "electron";
import type { Rectangle, WebContents } from "electron";

import { createCardClock } from "./card-clock";
import { hideWindow } from "./hide-window";
import { keepOnTop } from "./keep-on-top";
import { harden, secureWebPreferences } from "./window-security";

const isMac = process.platform === "darwin";

export interface ScreenshotWindow {
  readonly webContents: WebContents;
  readonly dialogParent: BrowserWindow;
  readonly load: () => Promise<void>;
  /** Shows the card and inline composer beside the shelf, or in the corner of the screen under the pointer without one on a display. */
  /**
   * Shows the card with its note pane and the keyboard, as always; with `quiet` (#170, "Write a
   * note on the last capture" set) alone, without the keyboard, which stays in the app in front:
   * one action, Add to Shelf, and `write` opens the note.
   */
  readonly show: (
    view: ScreenshotView,
    shelf: Rectangle | null,
    options?: { readonly quiet?: boolean }
  ) => void;
  /**
   * Opens the note pane beside the card and gives it the keyboard: the capture keys, or the card's
   * Add a Note, asked to write. `nudge` first, on Windows, where only the last input's program may take it.
   */
  readonly write: (nudge: () => void) => void;
  /** The note pane is open. */
  readonly isWriting: () => boolean;
  /**
   * Changes the view while it shows, without moving or refocusing it: new
   * sections or shortcuts, the item Add to “…” names, or how its save stands,
   * for as long as it had.
   */
  readonly update: (change: Partial<ScreenshotView>) => void;
  readonly hide: (options?: { readonly returnFocus?: boolean }) => void;
  readonly isVisible: () => boolean;
  readonly isFocused: () => boolean;
  /** Where the card is, or was last shown. */
  readonly bounds: () => Rectangle;
  /** The pointer or the keyboard is on the card: it stays until both leave. */
  readonly hover: (on: boolean) => void;
  /** Keeps the card until it is used or dismissed. */
  readonly hold: () => void;
  /** Keeps the card while it shows a save (`on`), and gives it its time again after. */
  readonly holdForSave: (on: boolean) => void;
  /** Typing in the inline composer pauses the card's time. */
  readonly typing: (active: boolean) => void;
  /** A caption written in the composer pauses it too. */
  readonly captioned: (on: boolean) => void;
  /** Whether the card holds a written caption: a newer screenshot must not replace it. */
  readonly isCaptioned: () => boolean;
  readonly view: () => ScreenshotView | null;
  readonly onView: (listener: (view: ScreenshotView | null) => void) => void;
  readonly allowClose: () => void;
}

const ignore = (): void => undefined;

const toRect = (bounds: Rectangle): Rect<"screen"> =>
  rect(bounds.x, bounds.y, bounds.width, bounds.height);

const placement = (view: ScreenshotView, shelf: Rectangle | null): Rectangle =>
  placeShotCard(
    screenshotCardHeight(view.widthPx, view.heightPx),
    shelf === null ? null : toRect(shelf),
    screen.getAllDisplays().map(({ workArea }) => toRect(workArea)),
    toRect(
      screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
    )
  );

/**
 * A floating card with an inline composer for a new screenshot. It floats
 * above the shelf. At rest it is the card alone, without the keyboard, so the
 * user keeps typing where they were; asked to write, the note pane opens beside
 * it with the keyboard, which goes back when it is dismissed.
 */
export const createScreenshotWindow = (options: {
  readonly preload: string;
  readonly url: string;
  readonly hasOtherVisibleWindow: () => boolean;
}): ScreenshotWindow => {
  let current: ScreenshotView | null = null;
  let closable = false;
  let captionActive = false;
  // The window with its note pane, where the card was placed; at rest it holds the card alone.
  let full: Rectangle | null = null;
  let listener: (view: ScreenshotView | null) => void = ignore;

  const window = new BrowserWindow({
    acceptFirstMouse: true,
    backgroundColor: "#00000000",
    focusable: true,
    frame: false,
    fullscreenable: false,
    hasShadow: false,
    height: SCREENSHOT_MIN_HEIGHT_DIP + 2 * SCREENSHOT_PAD_DIP,
    maximizable: false,
    minimizable: false,
    resizable: false,
    show: false,
    skipTaskbar: true,
    transparent: true,
    type: isMac ? "panel" : undefined,
    webPreferences: secureWebPreferences(options.preload),
    width:
      SCREENSHOT_CARD_WIDTH_DIP +
      SCREENSHOT_PANE_GAP_DIP +
      SCREENSHOT_COMPOSER_WIDTH_DIP +
      2 * SCREENSHOT_PAD_DIP,
  });

  // One level above the floating shelf, which would otherwise cover it.
  const raise = (): void => {
    window.setAlwaysOnTop(true, "floating", 1);
  };

  raise();
  keepOnTop(window, { raise, wanted: () => true });
  window.setVisibleOnAllWorkspaces(true, {
    skipTransformProcessType: true,
    visibleOnFullScreen: true,
  });
  harden(window.webContents, "screenshot");

  const hide = ({
    returnFocus = true,
  }: { readonly returnFocus?: boolean } = {}): void => {
    const wasFocused = !window.isDestroyed() && window.isFocused();

    clock.hidden();
    captionActive = false;
    full = null;
    current = null;
    listener(null);

    if (!window.isDestroyed() && window.isVisible()) {
      hideWindow(window, { raise });

      if (
        isMac &&
        wasFocused &&
        returnFocus &&
        !options.hasOtherVisibleWindow()
      ) {
        app.hide();
      }
    }
  };

  const clock = createCardClock({
    expire: () => {
      hide();
    },
    setTimer: (run, ms) => {
      const timer = setTimeout(run, ms);

      return () => {
        clearTimeout(timer);
      };
    },
  });

  window.on("close", (event) => {
    if (!closable) {
      event.preventDefault();
      hide({ returnFocus: true });
    }
  });

  window.on("focus", () => {
    clock.focus(true);
  });

  window.on("blur", () => {
    clock.focus(false);
  });

  return {
    allowClose: () => {
      closable = true;
    },
    bounds: () => window.getBounds(),
    dialogParent: window,
    hide,
    hold: clock.hold,
    holdForSave: clock.holdForSave,
    hover: clock.hover,
    isFocused: () =>
      !window.isDestroyed() && window.isVisible() && window.isFocused(),
    isWriting: () => current?.writing === true,
    // Asked by the tutorial while the app quits, too: a destroyed window throws.
    isVisible: () => !window.isDestroyed() && window.isVisible(),
    load: async () => {
      await window.loadURL(options.url);
    },
    onView: (next) => {
      listener = next;
    },
    show: (view, shelf, { quiet = false } = {}) => {
      if (window.isDestroyed()) {
        return;
      }

      current = { ...view, writing: !quiet };
      captionActive = false;
      listener(current);
      full = placement(view, shelf);

      if (quiet) {
        window.setBounds(cardOnlyBounds(full));
        // No app.show() and no focus: either would take the keyboard from the app in front.
        window.showInactive();
        clock.shown();

        return;
      }

      window.setBounds(full);

      if (isMac) {
        app.show();
      }

      window.show();
      window.focus();
      clock.shown();
    },
    write: (nudge) => {
      if (window.isDestroyed() || !window.isVisible() || current === null) {
        return;
      }

      current = { ...current, writing: true };
      listener(current);

      if (full !== null) {
        window.setBounds(full);
      }

      nudge();

      if (isMac) {
        app.show();
      }

      window.show();
      window.focus();
    },
    captioned: (on) => {
      captionActive = on;
      clock.captioned(on);
    },
    isCaptioned: () => current !== null && captionActive,
    typing: clock.typing,
    update: (change) => {
      if (current === null) {
        return;
      }

      current = { ...current, ...change };
      listener(current);
    },
    view: () => current,
    webContents: window.webContents,
  };
};
