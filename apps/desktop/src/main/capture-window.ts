import type { CaptureView } from "@shared/contracts";
import {
  CAPTURE_MIN_HEIGHT_DIP,
  CAPTURE_SHADOW_PAD_DIP,
  CAPTURE_WIDTH_DIP,
  captureWidth,
  captureWindowBounds,
  rect,
} from "@shared/geometry";
import type { Rect } from "@shared/geometry";
import { app, BrowserWindow, screen } from "electron";
import type { Rectangle, WebContents } from "electron";

import { hideWindow } from "./hide-window";
import { keepOnTop } from "./keep-on-top";
import { harden, secureWebPreferences } from "./window-security";

const isMac = process.platform === "darwin";

export interface CaptureWindow {
  readonly webContents: WebContents;
  readonly dialogParent: BrowserWindow;
  readonly load: () => Promise<void>;
  readonly show: (view: CaptureView) => void;
  /** Pushes updated sections or shortcuts while open without moving or refocusing. */
  readonly update: (view: CaptureView) => void;
  readonly hide: (options?: { readonly returnFocus?: boolean }) => void;
  readonly fitHeight: (height: number) => void;
  /** Pictures wait beside the note: the window grows to the right for their column, or back. */
  readonly setWide: (wide: boolean) => void;
  readonly setHasDraft: (hasDraft: boolean) => void;
  /** Whether the page holds a draft: a blur then leaves the window open. */
  readonly hasDraft: () => boolean;
  /** Brings the open window forward with its page untouched. */
  readonly focus: () => void;
  readonly isVisible: () => boolean;
  readonly isFocused: () => boolean;
  readonly view: () => CaptureView | null;
  readonly onView: (listener: (view: CaptureView | null) => void) => void;
  readonly allowClose: () => void;
}

const ignore = (): void => undefined;

const toRect = (bounds: Rectangle): Rect<"screen"> =>
  rect(bounds.x, bounds.y, bounds.width, bounds.height);

/**
 * A floating panel for Quick Capture: opens centered in the upper third of
 * the active display with an optional captured selection or an empty composer.
 */
export const createCaptureWindow = (options: {
  readonly preload: string;
  readonly url: string;
  readonly hasOtherVisibleWindow: () => boolean;
  /**
   * Sends an input of Inset's own. Windows gives the keyboard only to the
   * program whose input was last, and after Double Shift that can be the
   * user's Shift: when the clipboard can't be read, no copy is sent.
   */
  readonly nudge: () => void;
  /** True while another window of Inset's works for this one, as Link Window…'s picker: a blur then leaves it open. */
  readonly heldOpen?: () => boolean;
}): CaptureWindow => {
  let current: CaptureView | null = null;
  let closable = false;
  let hasDraft = false;
  let lastHeight = CAPTURE_MIN_HEIGHT_DIP;
  let wide = false;
  let listener: (view: CaptureView | null) => void = ignore;

  const window = new BrowserWindow({
    acceptFirstMouse: true,
    backgroundColor: "#00000000",
    focusable: true,
    frame: false,
    fullscreenable: false,
    hasShadow: false,
    height: CAPTURE_MIN_HEIGHT_DIP,
    maximizable: false,
    minimizable: false,
    resizable: false,
    show: false,
    skipTaskbar: true,
    transparent: true,
    type: isMac ? "panel" : undefined,
    webPreferences: secureWebPreferences(options.preload),
    width: CAPTURE_WIDTH_DIP + 2 * CAPTURE_SHADOW_PAD_DIP,
  });

  const raise = (): void => {
    window.setAlwaysOnTop(true, "floating", 1);
  };

  raise();
  keepOnTop(window, { raise, wanted: () => true });
  window.setVisibleOnAllWorkspaces(true, {
    skipTransformProcessType: true,
    visibleOnFullScreen: true,
  });
  harden(window.webContents, "capture");

  const hide = ({
    returnFocus = true,
  }: { readonly returnFocus?: boolean } = {}): void => {
    const wasFocused = !window.isDestroyed() && window.isFocused();

    hasDraft = false;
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

  window.on("close", (event) => {
    if (!closable) {
      event.preventDefault();
      hide({ returnFocus: true });
    }
  });

  window.on("blur", () => {
    if (
      current !== null &&
      current.selection === null &&
      !hasDraft &&
      options.heldOpen?.() !== true
    ) {
      hide({ returnFocus: false });
    }
  });

  return {
    allowClose: () => {
      closable = true;
    },
    dialogParent: window,
    fitHeight: (height) => {
      lastHeight = height;

      if (window.isDestroyed() || !window.isVisible()) {
        return;
      }

      const bounds = window.getBounds();
      const { workArea } = screen.getDisplayMatching(bounds);

      const clampedHeight = Math.round(
        Math.min(Math.max(height, 1), workArea.height)
      );

      const maxY = workArea.y + workArea.height - clampedHeight;

      const clampedY =
        bounds.y + clampedHeight > workArea.y + workArea.height
          ? Math.max(workArea.y, maxY)
          : bounds.y;

      window.setBounds({ ...bounds, height: clampedHeight, y: clampedY });
    },
    setWide: (next) => {
      if (next === wide) {
        return;
      }

      wide = next;

      if (window.isDestroyed() || !window.isVisible()) {
        return;
      }

      const bounds = window.getBounds();
      const { workArea } = screen.getDisplayMatching(bounds);
      const width = Math.min(captureWidth(wide), workArea.width);

      // It keeps its left edge, unless the wider window would run past the screen's right.
      const x = Math.max(
        workArea.x,
        Math.min(bounds.x, workArea.x + workArea.width - width)
      );

      window.setBounds({ ...bounds, width, x });
    },
    focus: () => {
      if (window.isDestroyed() || !window.isVisible()) {
        return;
      }

      options.nudge();

      if (isMac) {
        app.show();
      }

      window.show();
      window.focus();
    },
    hide,
    isFocused: () =>
      !window.isDestroyed() && window.isVisible() && window.isFocused(),
    isVisible: () => !window.isDestroyed() && window.isVisible(),
    load: async () => {
      await window.loadURL(options.url);
    },
    onView: (next) => {
      listener = next;
    },
    hasDraft: () => hasDraft,
    setHasDraft: (draft) => {
      hasDraft = draft;
    },
    show: (view) => {
      if (window.isDestroyed()) {
        return;
      }

      current = view;
      hasDraft = false;
      // A draft that comes back with pictures opens wide at once, so it doesn't jump once the page says so.
      wide = (view.draft?.attachments?.length ?? 0) > 0;
      listener(view);

      const { workArea } = screen.getDisplayNearestPoint(
        screen.getCursorScreenPoint()
      );

      const placed = captureWindowBounds(lastHeight, toRect(workArea), wide);

      window.setBounds(placed);
      options.nudge();

      if (isMac) {
        app.show();
      }

      window.show();
      window.focus();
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
