import type { ScreenshotView } from "@shared/contracts";
import { placeShotCard, size } from "@shared/geometry";
import { BrowserWindow, screen } from "electron";
import type { Rectangle, WebContents } from "electron";

import { createCardClock } from "./card-clock";
import { harden, secureWebPreferences } from "./window-security";

const WIDTH = 280;
const MIN_HEIGHT = 180;
const MAX_HEIGHT = 260;

export interface ScreenshotWindow {
  readonly webContents: WebContents;
  readonly load: () => Promise<void>;
  /** Shows the card beside the shelf, or in the corner of the screen under the pointer without one on a display. */
  readonly show: (view: ScreenshotView, shelf: Rectangle | null) => void;
  readonly hide: () => void;
  readonly isVisible: () => boolean;
  /** Where the card is, or was last shown. */
  readonly bounds: () => Rectangle;
  /** The pointer or the keyboard is on the card: it stays until both leave. */
  readonly hover: (on: boolean) => void;
  /** Keeps the card until it is used or dismissed. */
  readonly hold: () => void;
  /** Keeps the card while it shows a save (`on`), and gives it its time again after. */
  readonly holdForSave: (on: boolean) => void;
  readonly view: () => ScreenshotView | null;
  /** The card shows how its save stands, where it is and for as long as it had. */
  readonly update: (change: Pick<ScreenshotView, "save">) => void;
  readonly onView: (listener: (view: ScreenshotView | null) => void) => void;
  readonly allowClose: () => void;
}

const ignore = (): void => undefined;

/** The card's height follows the screenshot's shape, within bounds. */
const heightFor = (view: ScreenshotView): number =>
  Math.round(
    Math.min(
      MAX_HEIGHT,
      Math.max(MIN_HEIGHT, (WIDTH * view.heightPx) / view.widthPx)
    )
  );

const placement = (height: number, shelf: Rectangle | null): Rectangle =>
  placeShotCard(
    size(WIDTH, height),
    shelf,
    screen.getAllDisplays().map(({ workArea }) => workArea),
    screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
  );

/**
 * A small card for a new screenshot, like the one macOS shows in the corner.
 * It floats above the shelf and takes clicks without taking focus from the
 * app in front; the first click acts at once.
 */
export const createScreenshotWindow = (options: {
  readonly preload: string;
  readonly url: string;
}): ScreenshotWindow => {
  let current: ScreenshotView | null = null;
  let closable = false;
  let listener: (view: ScreenshotView | null) => void = ignore;

  const window = new BrowserWindow({
    acceptFirstMouse: true,
    backgroundColor: "#00000000",
    // Windows' counterpart of the panel: clicks and drags work, the app in front keeps the keyboard.
    focusable: process.platform !== "win32",
    frame: false,
    fullscreenable: false,
    hasShadow: true,
    height: MIN_HEIGHT,
    maximizable: false,
    minimizable: false,
    resizable: false,
    show: false,
    skipTaskbar: true,
    transparent: true,
    type: process.platform === "darwin" ? "panel" : undefined,
    webPreferences: secureWebPreferences(options.preload),
    width: WIDTH,
  });

  // One level above the floating shelf, which would otherwise cover it.
  window.setAlwaysOnTop(true, "floating", 1);
  window.setVisibleOnAllWorkspaces(true, {
    skipTransformProcessType: true,
    visibleOnFullScreen: true,
  });
  harden(window.webContents, "screenshot");

  window.on("close", (event) => {
    if (!closable) {
      event.preventDefault();
    }
  });

  const close = (): void => {
    current = null;
    listener(null);

    if (window.isVisible()) {
      window.hide();
    }
  };

  const clock = createCardClock({
    expire: close,
    setTimer: (run, ms) => {
      const timer = setTimeout(run, ms);

      return () => {
        clearTimeout(timer);
      };
    },
  });

  const hide = (): void => {
    clock.hidden();
    close();
  };

  return {
    allowClose: () => {
      closable = true;
    },
    bounds: () => window.getBounds(),
    hide,
    hover: clock.hover,
    hold: clock.hold,
    holdForSave: clock.holdForSave,
    // Asked by the tutorial while the app quits, too: a destroyed window throws.
    isVisible: () => !window.isDestroyed() && window.isVisible(),
    load: async () => {
      await window.loadURL(options.url);
    },
    onView: (next) => {
      listener = next;
    },
    show: (view, shelf) => {
      current = view;
      listener(view);
      window.setBounds(placement(heightFor(view), shelf));
      window.showInactive();
      clock.shown();
    },
    update: (change) => {
      if (current !== null) {
        current = { ...current, ...change };
        listener(current);
      }
    },
    view: () => current,
    webContents: window.webContents,
  };
};
