import {
  dockShelf,
  draggedFrom,
  keepInside,
  rect,
  SHELF_MIN_HEIGHT_DIP,
  SHELF_MIN_WIDTH_DIP,
  WINDOWS_FRAME_INSET_DIP,
} from "@shared/geometry";
import type { Rect } from "@shared/geometry";
import { app, BrowserWindow, screen } from "electron";
import type { Rectangle, WebContents } from "electron";

import { hideWindow } from "./hide-window";
import { keepOnTop } from "./keep-on-top";
import { ON_EVERY_SPACE, showOnThisSpace } from "./show-on-this-space";
import { harden, secureWebPreferences } from "./window-security";

const isMac = process.platform === "darwin";

/**
 * Windows rounds a window by 8 px at most. The shelf's window is
 * transparent there, so the page can draw a panel whose corners match the
 * fields inside it.
 */
const ownsCorners = isMac || process.platform === "win32";

export interface ShelfWindow {
  readonly webContents: WebContents;
  readonly load: () => Promise<void>;
  readonly isVisible: () => boolean;
  /** Minimized to the taskbar or the Dock. */
  readonly isMinimized: () => boolean;
  /** Un-minimizes the shelf where it was, without docking it again; reported as `restored`. */
  readonly restore: () => void;
  readonly isFocused: () => boolean;
  /** Where the shelf is on screen, or null while it is hidden or minimized. */
  readonly bounds: () => Rectangle | null;
  /**
   * Docks to the given window, or opens at the right, centred, without one.
   * Once the user has dragged the shelf, it opens where they left it instead.
   */
  readonly show: (target: Rect<"screen"> | null) => void;
  /** The user dragged the shelf, so it opens where they left it until Snap Back Beside Window. */
  readonly isHeld: () => boolean;
  /** Where the user left the shelf, after each drag or resize of it; null once it snaps back. */
  readonly onHeldChanged: (
    listener: (place: Rect<"screen"> | null) => void
  ) => void;
  /** Lets go of the place the user dragged the shelf to and, while it shows, docks it to `target` again. */
  readonly snapBack: (target: Rect<"screen"> | null) => void;
  /** Hides and hands focus back to the app that was in front. */
  readonly hide: () => void;
  /**
   * The user went to another Space (macOS). The shelf lives on one Space, so it closes rather than
   * stay open where nobody sees it; opening it again brings it to the Space the user is on.
   */
  readonly leaveSpace: () => void;
  /**
   * `opened`: a shortcut, the tray or a notice showed it, and the note field
   * may take the keyboard. `restored`: un-minimized from the taskbar or the
   * Dock, where the keyboard stays where it was.
   */
  readonly onShown: (
    listener: (bounds: Rectangle, how: ShownHow) => void
  ) => void;
  readonly onHidden: (listener: () => void) => void;
  /** The shelf lost the keyboard, to another window or by hiding. */
  readonly onBlur: (listener: () => void) => void;
  /** Gives the shelf the keyboard: when another Inset window closes over it, or a screenshot is added to it. */
  readonly focus: () => void;
  /** The window a file dialog belongs to, so it opens above the shelf. */
  readonly dialogParent: BrowserWindow;
  /** While the quit prompt shows, the shelf floats above every Inset window. */
  readonly raiseForPrompt: (on: boolean) => void;
  readonly allowClose: () => void;
  /** Off by default, so the shelf stacks like any window; the Window menu turns it on. */
  readonly setFloatOnTop: (on: boolean) => void;
}

export type ShownHow = "opened" | "restored";

export interface ShelfWindowOptions {
  readonly preload: string;
  readonly url: string;
  /** Where the user left the shelf when the app last ran: it opens there, not beside the window. */
  readonly heldPlace?: Rect<"screen"> | null;
}

const ignore = (): void => undefined;

/**
 * How long an opened shelf stays on every Space before it keeps to the one it opened on. Long enough
 * for macOS to have it on screen there, so leaving the other Spaces doesn't send it, and the user,
 * back to where it was. Meanwhile a Space change doesn't close it: it is the one the opening caused.
 */
const SETTLE_ON_SPACE_MS = 300;

const toRect = (bounds: Rectangle): Rect<"screen"> =>
  rect(bounds.x, bounds.y, bounds.width, bounds.height);

const placement = (target: Rect<"screen"> | null): Rectangle => {
  const display =
    target === null
      ? screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
      : screen.getDisplayMatching(target);

  return dockShelf(
    target,
    toRect(display.workArea),
    process.platform === "win32" ? WINDOWS_FRAME_INSET_DIP : 0
  );
};

/**
 * A window beside the window in front. It stacks, switches, minimizes and
 * restores like any other window, with its own taskbar entry on Windows,
 * and stays above other windows only with Float on Top. On macOS it lives
 * on one Space: it opens on the Space the user is on, beside the window in
 * front, and closes when the user leaves that Space. macOS draws its translucent
 * sidebar material behind the content, and on Windows the page draws its own
 * rounded panel.
 */
export const createShelfWindow = (options: ShelfWindowOptions): ShelfWindow => {
  let closable = false;
  let floating = false;
  // While the quit prompt shows, the shelf floats above the drawing window.
  let prompting = false;
  // Set while a shelf just opened is still on every Space, before it settles on the one the user is on.
  let arriving: ReturnType<typeof setTimeout> | null = null;
  // show() restores a minimized shelf itself, and says it is shown once.
  let showing = false;
  let onShown: (bounds: Rectangle, how: ShownHow) => void = ignore;
  let onHidden: () => void = ignore;
  let onHeldChanged: (place: Rect<"screen"> | null) => void = ignore;
  /** Where Inset last put the window; a move away from it is the user's drag. */
  let placed: Rect<"screen"> | null = null;
  /** Inset is moving the window itself. */
  let placing = false;
  /** Where and how large the user left the shelf; each show fits this, not a fitted copy, to the screens there are. */
  let heldRect: Rect<"screen"> | null = options.heldPlace ?? null;
  /** The user dragged the shelf: it opens where they left it, at the size they left it. */
  let held = heldRect !== null;

  const window = new BrowserWindow({
    backgroundColor: ownsCorners ? "#00000000" : undefined,
    frame: false,
    fullscreenable: false,
    hasShadow: true,
    maximizable: false,
    minHeight: SHELF_MIN_HEIGHT_DIP,
    minWidth: SHELF_MIN_WIDTH_DIP,
    minimizable: true,
    show: false,
    skipTaskbar: false,
    title: "Inset Shelf",
    transparent: ownsCorners,
    vibrancy: isMac ? "sidebar" : undefined,
    visualEffectState: isMac ? "active" : undefined,
    webPreferences: secureWebPreferences(options.preload),
    ...(options.heldPlace === undefined || options.heldPlace === null
      ? placement(null)
      : keepInside(
          options.heldPlace,
          toRect(screen.getDisplayMatching(options.heldPlace).workArea)
        )),
  });

  // "floating" sits above normal windows and below menus and the Dock.
  const raise = (): void => {
    window.setAlwaysOnTop(true, "floating");
  };

  /** Puts the shelf at the level it should have now: the quit prompt's, Float on Top's, or normal. */
  const applyLevel = (): void => {
    if (prompting) {
      // One level above the drawing window, which floats one above the shelf.
      window.setAlwaysOnTop(true, "floating", 2);
    } else {
      window.setAlwaysOnTop(floating, "floating");
    }
  };

  keepOnTop(window, { raise, wanted: () => floating });
  // One Space at a time (over apps in full screen too); opening it moves it to the Space you are on.
  window.setVisibleOnAllWorkspaces(false, ON_EVERY_SPACE);
  harden(window.webContents, "shelf");

  /** Hidden and minimized both count as closed: a shortcut or the tray opens it again. */
  const shown = (): boolean => window.isVisible() && !window.isMinimized();

  const place = (bounds: Rectangle): void => {
    const now = window.getBounds();

    // Placing a window where it is already can still nudge it by a rounded pixel on Windows.
    if (
      bounds.x !== now.x ||
      bounds.y !== now.y ||
      bounds.width !== now.width ||
      bounds.height !== now.height
    ) {
      // Where macOS says it moved at once, the move is Inset's own.
      placing = true;
      window.setBounds(bounds);
      placing = false;
    }

    placed = toRect(window.getBounds());
  };

  const hold = (bounds: Rect<"screen">): void => {
    held = true;
    heldRect = bounds;
    placed = bounds;
    onHeldChanged(bounds);
  };

  const letGo = (): void => {
    heldRect = null;

    if (held) {
      held = false;
      onHeldChanged(null);
    }
  };

  // Inset's own placing moves the window too: only a move away from where it put it is a drag.
  window.on("moved", () => {
    if (placing || !shown() || placed === null) {
      return;
    }

    const now = toRect(window.getBounds());

    // Electron can report Inset's own placing after it returns: that lands where Inset put the window. Once held, every move away from there is the user's, however small.
    const moved = held
      ? now.x !== placed.x || now.y !== placed.y
      : draggedFrom(placed, now);

    if (moved) {
      hold(now);
    }
  });

  // A shelf left where the user dragged it keeps the size they give it too.
  window.on("resized", () => {
    if (!held || placing || !shown() || placed === null) {
      return;
    }

    const now = toRect(window.getBounds());

    if (now.width !== placed.width || now.height !== placed.height) {
      hold(now);
    }
  });

  /** Where the shelf left by the user shows again: there, whole on a screen that is still connected. */
  const heldPlace = (): Rectangle => {
    const bounds = heldRect ?? toRect(window.getBounds());

    return keepInside(
      bounds,
      toRect(screen.getDisplayMatching(bounds).workArea)
    );
  };

  const hide = (): void => {
    if (!window.isVisible()) {
      return;
    }

    hideWindow(window, { raise });

    if (isMac) {
      app.hide();
    }

    onHidden();
  };

  // Minimized from the taskbar, the Dock or Window › Minimize, the shelf is out of sight like a hidden one.
  window.on("minimize", () => {
    onHidden();
  });

  window.on("restore", () => {
    // macOS puts back the level the shelf had when it was minimized; Float on Top or the quit prompt may have changed it since.
    applyLevel();

    if (!showing && window.isVisible()) {
      onShown(window.getBounds(), "restored");
    }
  });

  window.on("close", (event) => {
    if (!closable) {
      event.preventDefault();
      hide();
    }
  });

  window.webContents.on("render-process-gone", () => {
    if (!window.isDestroyed()) {
      window.reload();
    }
  });

  return {
    allowClose: () => {
      closable = true;
    },
    hide,
    leaveSpace: () => {
      // A Space change while the shelf is still arriving is the one opening it caused, not the user leaving.
      if (arriving !== null || window.isDestroyed() || !shown()) {
        return;
      }

      // The keyboard is already with whatever the user went to, so nothing is handed back.
      window.hide();
      onHidden();
    },
    dialogParent: window,
    focus: () => {
      // From another app's window in front, macOS brings Inset forward first.
      if (isMac) {
        app.focus({ steal: true });
      }

      window.focus();
    },
    bounds: () => (shown() ? window.getBounds() : null),
    isFocused: () => shown() && window.isFocused(),
    isVisible: () => !window.isDestroyed() && shown(),
    isMinimized: () => !window.isDestroyed() && window.isMinimized(),
    restore: () => {
      if (!window.isDestroyed() && window.isMinimized()) {
        window.restore();
      }
    },
    load: async () => {
      await window.loadURL(options.url);
    },
    onBlur: (listener) => {
      window.on("blur", listener);
    },
    onHidden: (listener) => {
      onHidden = listener;
    },
    onShown: (listener) => {
      onShown = listener;
    },
    setFloatOnTop: (on) => {
      floating = on;

      if (on) {
        raise();
      } else {
        window.setAlwaysOnTop(false);
      }
    },
    raiseForPrompt: (on) => {
      if (window.isDestroyed()) {
        return;
      }

      prompting = on;
      applyLevel();
    },
    show: (target) => {
      if (window.isDestroyed()) {
        return;
      }

      // A shortcut or the tray brings a minimized shelf back where it opens.
      if (window.isMinimized()) {
        showing = true;
        window.restore();
        showing = false;
      }

      place(held ? heldPlace() : placement(target));

      showOnThisSpace(window, {
        appHidden: () => isMac && app.isHidden(),
        everySpace: false,
        later: (leaveOtherSpaces) => {
          if (arriving !== null) {
            clearTimeout(arriving);
          }

          arriving = setTimeout(() => {
            arriving = null;

            if (!window.isDestroyed()) {
              leaveOtherSpaces();
            }
          }, SETTLE_ON_SPACE_MS);
        },
        mac: isMac,
        unhideApp: () => {
          app.show();
        },
      });
      onShown(window.getBounds(), "opened");
    },
    isHeld: () => held,
    onHeldChanged: (listener) => {
      onHeldChanged = listener;
    },
    snapBack: (target) => {
      letGo();

      if (!window.isDestroyed() && shown()) {
        place(placement(target));
      }
    },
    webContents: window.webContents,
  };
};
