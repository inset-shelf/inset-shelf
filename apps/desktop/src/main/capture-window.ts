import type { CaptureView } from "@shared/contracts";
import {
  CAPTURE_MIN_HEIGHT_DIP,
  CAPTURE_SHADOW_PAD_DIP,
  CAPTURE_WIDTH_DIP,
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

/** The part of a BrowserWindow that `showOnThisSpace` drives. */
export interface SpaceWindow {
  readonly setVisibleOnAllWorkspaces: BrowserWindow["setVisibleOnAllWorkspaces"];
  readonly showInactive: () => void;
  readonly show: () => void;
  readonly focus: () => void;
}

/** Every Space, and over apps in full screen; the process stays a regular app with its Dock icon. */
const ON_EVERY_SPACE = {
  skipTransformProcessType: true,
  visibleOnFullScreen: true,
} as const;

/**
 * Shows Quick Capture with the keyboard on the Space the user is on.
 *
 * On macOS, Inset hides itself to hand the keyboard back, and unhiding it activates the app. With
 * no Inset window on the current Space, macOS then switches to the Space that holds its other open
 * windows (Settings, Archive, a drawing…), and Quick Capture opened over there. So the panel, which
 * joins every Space and doesn't activate the app, is put on screen here first; then a hidden Inset
 * is unhidden, which finds one of its windows on this Space and stays; then the panel takes the keys.
 */
export const showOnThisSpace = (
  window: SpaceWindow,
  options: {
    readonly mac: boolean;
    /** Whether Inset is hidden (macOS), so its windows can't show until it is unhidden. */
    readonly appHidden: () => boolean;
    readonly unhideApp: () => void;
  }
): void => {
  if (options.mac) {
    window.setVisibleOnAllWorkspaces(true, ON_EVERY_SPACE);
    window.showInactive();

    if (options.appHidden()) {
      options.unhideApp();
    }
  }

  window.show();
  window.focus();
};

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
  window.setVisibleOnAllWorkspaces(true, ON_EVERY_SPACE);
  harden(window.webContents, "capture");

  const bringForward = (): void => {
    showOnThisSpace(window, {
      appHidden: () => isMac && app.isHidden(),
      mac: isMac,
      unhideApp: () => {
        app.show();
      },
    });
  };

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
    focus: () => {
      if (window.isDestroyed() || !window.isVisible()) {
        return;
      }

      options.nudge();
      bringForward();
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
      listener(view);

      const { workArea } = screen.getDisplayNearestPoint(
        screen.getCursorScreenPoint()
      );

      const placed = captureWindowBounds(lastHeight, toRect(workArea));

      window.setBounds(placed);
      options.nudge();
      bringForward();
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
