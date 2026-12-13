import type { BrowserWindow } from "electron";

/** The part of a BrowserWindow that `showOnThisSpace` drives. */
export interface SpaceWindow {
  readonly setVisibleOnAllWorkspaces: BrowserWindow["setVisibleOnAllWorkspaces"];
  readonly showInactive: () => void;
  readonly show: () => void;
  readonly focus: () => void;
}

/** Every Space, and over apps in full screen; the process stays a regular app with its Dock icon. */
export const ON_EVERY_SPACE = {
  skipTransformProcessType: true,
  visibleOnFullScreen: true,
} as const;

/**
 * Shows a window with the keyboard on the Space the user is on.
 *
 * On macOS, Inset hides itself to hand the keyboard back, and unhiding it activates the app. With
 * no Inset window on the current Space, macOS then switches to the Space that holds its other open
 * windows (Settings, Archive, a drawing…), and the window opened over there. So the window first
 * joins every Space and is put on screen here without activating; then a hidden Inset is unhidden,
 * which finds one of its windows on this Space and stays; then the window takes the keys.
 *
 * A one-Space window (the shelf) leaves the other Spaces again once macOS has put it on this one,
 * through `later`. Leaving them at once, in the same turn as the show, lets macOS keep the window on
 * the Space it was on before and switch the user there as Inset activates.
 */
export type Spaces =
  /** Stays on every Space (Quick Capture). */
  | { readonly everySpace: true }
  /** Stays on the Space it opened on (the shelf); `later` runs the step that leaves the others, once the window is here. */
  | {
      readonly everySpace: false;
      readonly later: (leaveOtherSpaces: () => void) => void;
    };

export const showOnThisSpace = (
  window: SpaceWindow,
  options: Spaces & {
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

  if (options.mac && !options.everySpace) {
    options.later(() => {
      window.setVisibleOnAllWorkspaces(false, ON_EVERY_SPACE);
    });
  }
};
