import type { ScreenshotView } from "@shared/contracts";
import { TEXT_MAX } from "@shared/shelf";

/** What the composer beside the card does with its words, as the card's save stands. */
export interface CardComposer {
  /**
   * An item holds the picture. An attachment keeps no caption, so the
   * composer takes no words and saves none: Return and Save would ask for an
   * add the shelf refuses.
   */
  readonly locked: boolean;
  /**
   * Words typed before the composer locked. Retry on the item would close
   * the card over them, so it is off until the screenshot is off the item
   * and Add to Shelf can take both.
   */
  readonly keepsWords: boolean;
}

export const cardComposer = (
  save: ScreenshotView["save"],
  text: string
): CardComposer => {
  const locked = save.state !== "idle" && save.placed?.to === "item";

  return { keepsWords: locked && text.trim() !== "", locked };
};

/** The composer's words as the caption an add or a drag sends: cut to what a caption holds, as Return cuts them, so main never turns the request away. The draft itself stays whole in the composer. */
export const cardCaption = (text: string): string =>
  text.trim().slice(0, TEXT_MAX);
