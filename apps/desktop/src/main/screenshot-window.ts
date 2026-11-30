import type { ScreenshotView } from "@shared/contracts";
import {
  rect,
  SCREENSHOT_CARD_WIDTH_DIP,
  SCREENSHOT_COMPOSER_WIDTH_DIP,
  SCREENSHOT_MIN_HEIGHT_DIP,
  SCREENSHOT_PAD_DIP,
  SCREENSHOT_PANE_GAP_DIP,
  screenshotCardHeight,
  screenshotWindowBounds,
} from "@shared/geometry";
import type { Rect } from "@shared/geometry";
import { app, BrowserWindow, screen } from "electron";
import type { Rectangle, WebContents } from "electron";

import { hideWindow } from "./hide-window";
import { keepOnTop } from "./keep-on-top";
import { harden, secureWebPreferences } from "./window-security";

const isMac = process.platform === "darwin";

/** Without the pointer or focus on it, the card goes after this long. */
const VISIBLE_MS = 12_000;

export interface ScreenshotWindow {
  readonly webContents: WebContents;
  readonly dialogParent: BrowserWindow;
  readonly load: () => Promise<void>;
  /** Shows the card and inline composer beside the shelf, or at the screen's bottom-right without it. */
  readonly show: (view: ScreenshotView, shelf: Rectangle | null) => void;
  /** Pushes updated sections or shortcuts while open without moving or refocusing. */
  readonly update: (view: ScreenshotView) => void;
  readonly hide: (options?: { readonly returnFocus?: boolean }) => void;
  readonly isVisible: () => boolean;
  readonly isFocused: () => boolean;
  /** The pointer is on the card: it stays until the pointer leaves. */
  readonly hover: (on: boolean) => void;
  /** Keeps the card until it is used or dismissed. */
  readonly hold: () => void;
  /** Typing in the inline composer holds the auto-dismiss timer. */
  readonly typing: (active: boolean) => void;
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

const placement = (
  view: ScreenshotView,
  shelf: Rectangle | null
): Rectangle => {
  const { workArea } =
    shelf === null
      ? screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
      : screen.getDisplayMatching(shelf);

  return screenshotWindowBounds(
    screenshotCardHeight(view.widthPx, view.heightPx),
    shelf === null ? null : toRect(shelf),
    toRect(workArea)
  );
};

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
  let hovered = false;
  let held = false;
  let typingActive = false;
  let captionActive = false;
  let timer: NodeJS.Timeout | undefined;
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

    clearTimeout(timer);
    hovered = false;
    held = false;
    typingActive = false;
    captionActive = false;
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

  const hideLater = (): void => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      hide();
    }, VISIBLE_MS);
  };

  window.on("close", (event) => {
    if (!closable) {
      event.preventDefault();
      hide({ returnFocus: true });
    }
  });

  window.on("focus", () => {
    clearTimeout(timer);
  });

  window.on("blur", () => {
    if (current !== null && !hovered && !held && !typingActive) {
      hideLater();
    }
  });

  return {
    allowClose: () => {
      closable = true;
    },
    dialogParent: window,
    hide,
    hold: () => {
      held = true;
      clearTimeout(timer);
    },
    hover: (on) => {
      hovered = on;

      if (hovered) {
        clearTimeout(timer);
      } else if (
        current !== null &&
        !held &&
        !typingActive &&
        !window.isFocused()
      ) {
        hideLater();
      }
    },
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
      held = false;
      typingActive = false;
      captionActive = false;
      listener(view);
      window.setBounds(placement(view, shelf));

      if (isMac) {
        app.show();
      }

      window.show();
      window.focus();

      if (!hovered && !window.isFocused()) {
        hideLater();
      } else {
        clearTimeout(timer);
      }
    },
    captioned: (on) => {
      captionActive = on;
    },
    isCaptioned: () => current !== null && captionActive,
    typing: (active) => {
      typingActive = active;

      if (active) {
        clearTimeout(timer);
      } else if (current !== null && !hovered && !held && !window.isFocused()) {
        hideLater();
      }
    },
    update: (view) => {
      if (current === null) {
        return;
      }

      current = view;
      listener(view);
    },
    view: () => current,
    webContents: window.webContents,
  };
};
