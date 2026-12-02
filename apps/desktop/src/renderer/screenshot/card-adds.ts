import type { ScreenshotView } from "@shared/contracts";
import type { ItemId } from "@shared/shelf";

/** What the pill reads: its add, Saving… while it writes, Retry once it failed, Saved once its item holds the screenshot and only the composer's words keep the card. */
export const PILL_LABEL = {
  failed: "Retry",
  idle: "Add to Shelf",
  saved: "Saved",
  saving: "Saving…",
} as const;

/** What Add to “…” reads before the item's name. */
const ITEM_LEAD = { failed: "Retry adding to", idle: "Add to" } as const;

/** Under the pill, once it is the only add: where it adds to, or where the screenshot is saved. After the pill's word it reads as one line: Retry adding to “…”, Saved in “…”. */
const SOLE_LEAD = {
  failed: "adding to",
  saved: "in",
  saving: "adding to",
} as const;

/**
 * Where an add puts the screenshot, as one word: the shelf, or one item. The
 * card keeps one button for each, whether it is drawn as the pill or as the
 * line. So a button the keyboard is on never comes to add somewhere else, and
 * when its add moves between the line and the pill, the keyboard moves with it.
 */
export type AddId = "shelf" | `item:${string}`;

/** The line of words under the pill. */
export type AddLine =
  /** Add to “…”, or Retry adding to “…” with the name on a second line: a press adds to the item. */
  | {
      readonly add: AddId;
      readonly item: ItemId;
      readonly kind: "add";
      readonly lead: string;
      readonly name: string;
      readonly stacked: boolean;
    }
  /** That add while it writes. */
  | { readonly add: AddId; readonly item: ItemId; readonly kind: "saving" }
  /** Only names the item the pill's Retry adds to: not a button. */
  | { readonly kind: "caption"; readonly lead: string; readonly name: string };

/** The card's adds: the white pill, and the line under it when an item can be named. */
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
  readonly line: AddLine | null;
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
 * Which adds the card offers. While the shelf holds the screenshot
 * (`save.placed`), the add for that place is the only one. Else Add to Shelf
 * is the pill, and Add to “…” the line under it when an item can be named.
 */
export const cardAdds = ({
  save,
  target,
}: Pick<ScreenshotView, "save" | "target">): CardAdds => {
  if (save.state !== "idle" && save.placed !== null) {
    const { placed, state } = save;

    if (placed.to === "shelf") {
      return { line: null, pill: shelfPill(state), sole: false };
    }

    return {
      line: { kind: "caption", lead: SOLE_LEAD[state], name: placed.label },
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

  const pill = shelfPill(
    save.state !== "idle" && save.to === "shelf" ? save.state : "idle"
  );

  if (target === null) {
    return { line: null, pill, sole: false };
  }

  const item =
    save.state !== "idle" && save.to === "item" ? save.state : "idle";

  const add: AddId = `item:${target.id}`;

  return {
    line:
      item === "saving"
        ? { add, item: target.id, kind: "saving" }
        : {
            add,
            item: target.id,
            kind: "add",
            lead: ITEM_LEAD[item],
            name: target.label,
            stacked: item === "failed",
          },
    pill,
    sole: false,
  };
};
