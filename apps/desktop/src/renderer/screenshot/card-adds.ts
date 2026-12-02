import type { ScreenshotView } from "@shared/contracts";
import type { ItemId } from "@shared/shelf";

/** What the pill reads: its add, Saving… while any save writes, Retry once it failed, Saved once its item holds the screenshot and only the composer's words keep the card. */
export const PILL_LABEL = {
  failed: "Retry",
  idle: "Add to Shelf",
  saved: "Saved",
  saving: "Saving…",
} as const;

/** Under the pill, once it is the only add: where it adds to, or where the screenshot is saved. After the pill's word it reads as one line, which is the pill's whole name: Retry adding to “…”, Saved in “…”. */
const SOLE_LEAD = {
  failed: "adding to",
  saved: "in",
  saving: "adding to",
} as const;

/**
 * Where the pill's add puts the screenshot, as one word: the shelf, or one
 * item. The pill is keyed by it, so a button the keyboard is on never comes
 * to add somewhere else.
 */
export type AddId = "shelf" | `item:${string}`;

/** The card's adds: the white pill, and under it the item its only Retry adds to. */
export interface CardAdds {
  readonly pill: {
    readonly add: AddId;
    /** The word on it. */
    readonly label: string;
    /** Its whole name, for a screen reader. */
    readonly name: string;
    /** The item a press adds the screenshot to; null for the shelf. */
    readonly item: ItemId | null;
  };
  /** Only names the item the pill's Retry adds to, or the screenshot is saved in: not a button. */
  readonly line: { readonly lead: string; readonly name: string } | null;
  /**
   * The screenshot is on its item: Retry adding to it is the only add, so it
   * is the pill, which reads Saved once the item's write landed.
   */
  readonly sole: boolean;
}

const shelfPill = (state: keyof typeof PILL_LABEL): CardAdds["pill"] => ({
  add: "shelf",
  item: null,
  label: PILL_LABEL[state],
  name: PILL_LABEL[state],
});

/**
 * Which add the card offers. While the shelf holds the screenshot
 * (`save.placed`), the add for that place is the only one. Else it is Add to
 * Shelf, which reads Saving… while any save writes, and Retry when it was
 * Add to Shelf that failed. Adding to an item is a drag of the picture.
 */
export const cardAdds = ({ save }: Pick<ScreenshotView, "save">): CardAdds => {
  if (save.state !== "idle" && save.placed !== null) {
    const { placed, state } = save;

    if (placed.to === "shelf") {
      return { line: null, pill: shelfPill(state), sole: false };
    }

    return {
      line: { lead: SOLE_LEAD[state], name: placed.label },
      pill: {
        add: `item:${placed.id}`,
        item: placed.id,
        label: PILL_LABEL[state],
        name:
          state === "saving"
            ? PILL_LABEL[state]
            : `${PILL_LABEL[state]} ${SOLE_LEAD[state]} “${placed.label}”`,
      },
      sole: true,
    };
  }

  if (save.state === "saving") {
    return { line: null, pill: shelfPill("saving"), sole: false };
  }

  return {
    line: null,
    pill: shelfPill(
      save.state === "failed" && save.to === "shelf" ? "failed" : "idle"
    ),
    sole: false,
  };
};
