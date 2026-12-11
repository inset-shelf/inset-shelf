import type { ScreenshotView } from "@shared/contracts";
import {
  cardOnlyBounds,
  placeShotCard,
  rect,
  SCREENSHOT_CARD_WIDTH_DIP,
  SCREENSHOT_MIN_HEIGHT_DIP,
  SCREENSHOT_PAD_DIP,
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
  /**
   * Shows the preview beside the shelf, or in the corner of the screen under the pointer without
   * one on a display, without the keyboard, which stays in the app in front. Its note is written in
   * Quick Capture.
   */
  readonly show: (view: ScreenshotView, shelf: Rectangle | null) => void;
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
 * The preview of a new screenshot, floating above the shelf: the picture and its actions, without
 * the keyboard, so the user keeps typing where they were. Its note is written in Quick Capture.
 */
export const createScreenshotWindow = (options: {
  readonly preload: string;
  readonly url: string;
  readonly hasOtherVisibleWindow: () => boolean;
}): ScreenshotWindow => {
  let current: ScreenshotView | null = null;
  let closable = false;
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
    width: SCREENSHOT_CARD_WIDTH_DIP + 2 * SCREENSHOT_PAD_DIP,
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
    // Asked by the tutorial while the app quits, too: a destroyed window throws.
    isVisible: () => !window.isDestroyed() && window.isVisible(),
    load: async () => {
      await window.loadURL(options.url);
    },
    onView: (next) => {
      listener = next;
    },
    show: (view, shelf) => {
      if (window.isDestroyed()) {
        return;
      }

      current = view;
      listener(current);
      // Placed as when it had a note pane beside it: the card alone, where it was.
      window.setBounds(cardOnlyBounds(placement(view, shelf)));
      // No app.show() and no focus: either would take the keyboard from the app in front.
      window.showInactive();
      clock.shown();
    },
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
