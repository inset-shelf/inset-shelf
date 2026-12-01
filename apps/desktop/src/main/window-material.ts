import { nativeTheme } from "electron";
import type { BrowserWindowConstructorOptions } from "electron";

/**
 * The shelf's translucent sidebar material on macOS, kept glassy while another
 * window has focus. Elsewhere the page's own opaque background (styles.css).
 */
export const windowMaterial = (): BrowserWindowConstructorOptions =>
  process.platform === "darwin"
    ? {
        backgroundColor: "#00000000",
        vibrancy: "sidebar",
        visualEffectState: "active",
      }
    : {
        backgroundColor: nativeTheme.shouldUseDarkColors
          ? "#0a0a0a"
          : "#ffffff",
      };
