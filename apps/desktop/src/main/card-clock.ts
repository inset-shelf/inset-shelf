/** Without the pointer, the keyboard or a caption on it, the screenshot card goes after this long. */
export const CARD_VISIBLE_MS = 12_000;

const ignore = (): void => undefined;

/** What can pause the card's time: the pointer on it, its window focused, typing in its composer, or a caption written there. */
type Pause = "hover" | "focus" | "typing" | "caption";

/**
 * When the screenshot card goes by itself: its time runs while it shows and
 * nothing holds it. The pointer or the keyboard on it (`hover`, `focus`),
 * typing in its composer (`typing`) or a caption written there (`captioned`)
 * pause it; `hold` (Keep on Screen) stops it until the card hides. A save can
 * also hold it, for as long as the card shows one, without changing Keep on
 * Screen.
 */
export const createCardClock = (options: {
  readonly setTimer: (run: () => void, ms: number) => () => void;
  /** Its time ran out. */
  readonly expire: () => void;
}) => {
  let showing = false;
  let held = false;
  let saveHeld = false;
  const paused = new Set<Pause>();
  let cancel = ignore;

  const stop = (): void => {
    cancel();
    cancel = ignore;
  };

  const hidden = (): void => {
    stop();
    showing = false;
    held = false;
    saveHeld = false;
    paused.clear();
  };

  const run = (): void => {
    stop();
    cancel = options.setTimer(() => {
      hidden();
      options.expire();
    }, CARD_VISIBLE_MS);
  };

  const resume = (): void => {
    if (paused.size > 0 || held || saveHeld) {
      stop();
    } else if (showing) {
      run();
    }
  };

  const pause = (reason: Pause, on: boolean): void => {
    if (on) {
      paused.add(reason);
    } else {
      paused.delete(reason);
    }

    resume();
  };

  return {
    /** The card shows a new screenshot: a fresh time and an empty composer, nothing held. */
    shown: (): void => {
      showing = true;
      held = false;
      saveHeld = false;
      paused.delete("typing");
      paused.delete("caption");
      resume();
    },
    /** The card went: nothing on it any more. */
    hidden,
    hover: (on: boolean): void => {
      pause("hover", on);
    },
    focus: (on: boolean): void => {
      pause("focus", on);
    },
    typing: (on: boolean): void => {
      pause("typing", on);
    },
    captioned: (on: boolean): void => {
      pause("caption", on);
    },
    hold: (): void => {
      held = true;
      stop();
    },
    /** A save holds the card (`on`), or none does any more. Told what it already knows, it changes nothing: the time it has runs on. */
    holdForSave: (on: boolean): void => {
      if (on === saveHeld) {
        return;
      }

      saveHeld = on;
      resume();
    },
  };
};
