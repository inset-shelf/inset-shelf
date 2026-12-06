import type { ScreenshotView } from "@shared/contracts";
import {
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
  readonly show: (
    view: ScreenshotView,
    shelf: Rectangle | null,
    options?: { readonly inactive?: boolean }
  ) => void;
  /** Gives the showing card the keyboard, its composer's note in front. */
  readonly focus: () => void;
  /** Shown without the keyboard, and not given it since. */
  readonly isQuiet: () => boolean;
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
 * above the shelf, takes focus on show so the user can type a caption at once,
 * and returns focus when dismissed.
 */
export const createScreenshotWindow = (options: {
  readonly preload: string;
  readonly url: string;
  readonly hasOtherVisibleWindow: () => boolean;
}): ScreenshotWindow => {
  let current: ScreenshotView | null = null;
  let closable = false;
  let captionActive = false;
  let quiet = false;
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
    quiet = false;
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
    quiet = false;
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
    focus: () => {
      if (window.isDestroyed() || !window.isVisible()) {
        return;
      }

      if (isMac) {
        app.show();
      }

      window.show();
      window.focus();
    },
    hide,
    hold: clock.hold,
    holdForSave: clock.holdForSave,
    hover: clock.hover,
    isFocused: () =>
      !window.isDestroyed() && window.isVisible() && window.isFocused(),
    isQuiet: () => quiet && !window.isDestroyed() && window.isVisible(),
    // Asked by the tutorial while the app quits, too: a destroyed window throws.
    isVisible: () => !window.isDestroyed() && window.isVisible(),
    load: async () => {
      await window.loadURL(options.url);
    },
    onView: (next) => {
      listener = next;
    },
    show: (view, shelf, { inactive = false } = {}) => {
      if (window.isDestroyed()) {
        return;
      }

      current = view;
      captionActive = false;
      listener(view);
      window.setBounds(placement(view, shelf));

      // A prototype's quiet card: no app.show(), which would take the keyboard from the app in front.
      if (inactive) {
        quiet = !window.isFocused();
        window.showInactive();
        clock.shown();

        return;
      }

      quiet = false;

      if (isMac) {
        app.show();
      }

      window.show();
      window.focus();
      clock.shown();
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
