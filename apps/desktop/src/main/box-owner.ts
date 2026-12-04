import { BaseWindow, screen } from "electron";

/** The desktop as `askInFront` needs it. */
export interface BoxDesk<Owner> {
  /** Sends an input of Inset's own: Windows lets a program take the foreground only when the last input was its. */
  readonly nudge: () => void;
  /** Puts a window on screen and asks for the foreground, for the box to belong to. */
  readonly open: () => Owner;
  /** Gives the keyboard to the app below when the owner still has it, and removes the owner. */
  readonly close: (owner: Owner) => void;
}

/**
 * Asks with a native box that takes the keyboard while another app is in
 * front, as after a Windows snip. A box has the foreground only when the
 * window it belongs to had it, and Windows gives that to no hidden window
 * and to no program whose input was not the last. So the box belongs to a
 * window of its own, on screen and asked to the front after an input of
 * Inset's. Windows leaves the keyboard with that window when the box closes,
 * so the window hands it to the app below before it goes.
 */
export const askInFront = async <Owner, Answer>(
  desk: BoxDesk<Owner>,
  ask: (owner: Owner) => Promise<Answer>
): Promise<Answer> => {
  desk.nudge();

  const owner = desk.open();

  try {
    return await ask(owner);
  } finally {
    desk.close(owner);
  }
};

/**
 * The real desktop: the owner is one clear pixel in the middle of the
 * display the pointer is on, where the box then opens, above every app's
 * windows so the box shows in front even when Windows refuses the foreground.
 */
export const boxDesk = (nudge: () => void): BoxDesk<BaseWindow> => ({
  close: (owner) => {
    if (owner.isDestroyed()) {
      return;
    }

    if (owner.isFocused()) {
      // The next window down gets the keyboard, and below an always-on-top window that is the taskbar (hideWindow).
      owner.setAlwaysOnTop(false);
      owner.blur();
    }

    owner.destroy();
  },
  nudge,
  open: () => {
    const { workArea } = screen.getDisplayNearestPoint(
      screen.getCursorScreenPoint()
    );

    const owner = new BaseWindow({
      alwaysOnTop: true,
      backgroundColor: "#00000000",
      frame: false,
      hasShadow: false,
      height: 1,
      maximizable: false,
      minimizable: false,
      resizable: false,
      show: false,
      skipTaskbar: true,
      transparent: true,
      width: 1,
      x: Math.round(workArea.x + workArea.width / 2),
      y: Math.round(workArea.y + workArea.height / 2),
    });

    owner.show();

    return owner;
  },
});
