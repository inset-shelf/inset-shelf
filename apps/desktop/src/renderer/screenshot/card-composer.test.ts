import { screenshotContract } from "@shared/contracts";
import { ItemIdSchema, TEXT_MAX } from "@shared/shelf";
import { describe, expect, it } from "vite-plus/test";

import { cardCaption, cardComposer } from "./card-composer";

const MESSAGE = "The disk is full.";

/** The screenshot attached to the item, not saved. */
const onItem = {
  id: ItemIdSchema.parse("3f1c2b9e-4a7d-4e21-9b0c-5d8e6f7a1c09"),
  label: "Quote from the movers",
  to: "item",
} as const;

/** The screenshot as a row of its own, not saved. */
const onShelf = { to: "shelf" } as const;

describe(cardComposer, () => {
  it("locks while an item holds the picture, after a refused write and while Retry writes", () => {
    expect([
      cardComposer({ message: MESSAGE, placed: onItem, state: "failed" }, ""),
      cardComposer({ placed: onItem, state: "saving" }, ""),
    ]).toStrictEqual([
      { keepsWords: false, locked: true },
      { keepsWords: false, locked: true },
    ]);
  });

  it("keeps the words typed before an item took the picture, which turns its Retry off", () => {
    expect(
      cardComposer(
        { message: MESSAGE, placed: onItem, state: "failed" },
        " the red banner "
      )
    ).toStrictEqual({ keepsWords: true, locked: true });
  });

  it("stays locked over the words once a write landed the picture on its item", () => {
    expect(
      cardComposer({ placed: onItem, state: "saved" }, "the red banner")
    ).toStrictEqual({ keepsWords: true, locked: true });
  });

  it("takes words while Add to Shelf can still save them", () => {
    const open = { keepsWords: false, locked: false };

    expect([
      cardComposer({ state: "idle" }, "the red banner"),
      cardComposer({ placed: null, state: "saving" }, "a"),
      cardComposer({ placed: onShelf, state: "saving" }, "a"),
      cardComposer({ message: MESSAGE, placed: onShelf, state: "failed" }, "a"),
      cardComposer(
        { message: MESSAGE, placed: null, state: "failed", to: null },
        "a"
      ),
    ]).toStrictEqual([open, open, open, open, open]);
  });
});

describe(cardCaption, () => {
  it.each([TEXT_MAX, TEXT_MAX + 1])(
    "sends a draft of %d characters as a caption a drag can start with",
    (length) => {
      const note = cardCaption("x".repeat(length));

      expect(note).toHaveLength(TEXT_MAX);
      expect(
        screenshotContract.methods.startDrag.input.safeParse({ note, seq: 1 })
          .success
      ).toBeTruthy();
    }
  );

  it("cuts after the blanks around the words are gone, so they take no room", () => {
    expect(cardCaption(`  ${"x".repeat(TEXT_MAX)}  `)).toBe(
      "x".repeat(TEXT_MAX)
    );
  });
});
