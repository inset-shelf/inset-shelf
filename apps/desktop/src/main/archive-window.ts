import { app, BrowserWindow, screen } from "electron";
import type { WebContents } from "electron";

import { followThemeInCaption, headerChrome } from "./caption-buttons";
import { hideWindow } from "./hide-window";
import { keepOnTop } from "./keep-on-top";
import { windowMaterial } from "./window-material";
import { harden, secureWebPreferences } from "./window-security";

/** About the shelf's proportions, a little wider: the Archive shows the same cards. */
const WIDTH = 420;
const HEIGHT = 620;
const MIN_WIDTH = 340;
const MIN_HEIGHT = 380;

const isMac = process.platform === "darwin";

export interface ArchiveWindow {
  readonly webContents: WebContents;
  readonly load: () => Promise<void>;
  /** Opens centred on the display under the pointer on first open; preserves size and position afterwards. */
  readonly open: () => void;
  readonly close: () => void;
  readonly isFocused: () => boolean;
  readonly isVisible: () => boolean;
}

/**
 * The Archive window: resizable, floating one level above the shelf so it is
 * never covered by it, showing archived items as the shelf's cards on the
 * shelf's material, to read and restore.
 */
export const createArchiveWindow = (options: {
  readonly preload: string;
  readonly url: string;
  /** Gives the keyboard back to the shelf when it is open; true when it did. */
  readonly handOff: () => boolean;
}): ArchiveWindow => {
  let positioned = false;

  const window = new BrowserWindow({
    ...windowMaterial(),
    fullscreenable: false,
    height: HEIGHT,
    minHeight: MIN_HEIGHT,
    minWidth: MIN_WIDTH,
    show: false,
    title: "Archive",
    ...headerChrome(),
    useContentSize: true,
    webPreferences: secureWebPreferences(options.preload),
    width: WIDTH,
  });

  const raise = (): void => {
    window.setAlwaysOnTop(true, "floating", 1);
  };

  raise();
  keepOnTop(window, { raise, wanted: () => true });
  harden(window.webContents, "archive");
  followThemeInCaption(window);

  window.on("close", (event) => {
    event.preventDefault();
    hideWindow(window, { handOff: options.handOff, raise });
  });

  return {
    close: () => {
      hideWindow(window, { handOff: options.handOff, raise });
    },
    isFocused: () =>
      !window.isDestroyed() && window.isVisible() && window.isFocused(),
    isVisible: () => !window.isDestroyed() && window.isVisible(),
    load: async () => {
      await window.loadURL(options.url);
    },
    open: () => {
      if (!positioned) {
        const { workArea } = screen.getDisplayNearestPoint(
          screen.getCursorScreenPoint()
        );

        window.setContentBounds({
          height: HEIGHT,
          width: WIDTH,
          x: Math.round(workArea.x + (workArea.width - WIDTH) / 2),
          y: Math.round(workArea.y + (workArea.height - HEIGHT) / 3),
        });
        positioned = true;
      }

      if (isMac) {
        app.show();
      }

      window.show();
      window.focus();
    },
    webContents: window.webContents,
  };
};
