import { app, BrowserWindow, nativeTheme, screen } from "electron";
import type { WebContents } from "electron";

import { followThemeInCaption, headerChrome } from "./caption-buttons";
import { hideWindow } from "./hide-window";
import { keepOnTop } from "./keep-on-top";
import { harden, secureWebPreferences } from "./window-security";

const WIDTH = 520;
const HEIGHT = 600;
const MIN_WIDTH = 380;
const MIN_HEIGHT = 320;

const isMac = process.platform === "darwin";

export interface ChangelogWindow {
  readonly webContents: WebContents;
  readonly load: () => Promise<void>;
  /** Opens centred on the display under the pointer on first open; keeps its size and position afterwards. */
  readonly open: () => void;
  readonly close: () => void;
  readonly isFocused: () => boolean;
}

/**
 * The Changelog window: every release's changes, newest first. Resizable,
 * floating one level above the shelf so it is never covered by it, as the
 * Archive window does.
 */
export const createChangelogWindow = (options: {
  readonly preload: string;
  readonly url: string;
  /** Gives the keyboard back to the shelf when it is open; true when it did. */
  readonly handOff: () => boolean;
}): ChangelogWindow => {
  let positioned = false;

  const window = new BrowserWindow({
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#0a0a0a" : "#ffffff",
    fullscreenable: false,
    height: HEIGHT,
    maximizable: false,
    minHeight: MIN_HEIGHT,
    minWidth: MIN_WIDTH,
    show: false,
    title: "Changelog",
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
  harden(window.webContents, "changelog");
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
    load: async () => {
      await window.loadURL(options.url);
    },
    open: () => {
      if (!positioned) {
        const { workArea } = screen.getDisplayNearestPoint(
          screen.getCursorScreenPoint()
        );

        window.setContentBounds({
          height: Math.min(HEIGHT, workArea.height),
          width: WIDTH,
          x: Math.round(workArea.x + (workArea.width - WIDTH) / 2),
          y: Math.round(workArea.y + Math.max(0, workArea.height - HEIGHT) / 3),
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
