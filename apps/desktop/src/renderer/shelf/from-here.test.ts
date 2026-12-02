import type { ShelfHere } from "@shared/contracts";
import { FROM_HERE } from "@shared/due";
import {
  hereWith,
  itemsFrom,
  onlyItems,
  openingOf,
  typedNote,
} from "@shared/recall";
import type { Opening } from "@shared/recall";
import {
  applyOp,
  ContextSchema,
  emptyShelf,
  groupItems,
  ItemIdSchema,
  SectionIdSchema,
} from "@shared/shelf";
import type { OpEnv, ShelfDoc } from "@shared/shelf";
import { describe, expect, it } from "vite-plus/test";

import { noteHere, onlyFromHere, withoutStaleHere } from "./from-here";

const HERE: ShelfHere = {
  filter: true,
  ids: [ItemIdSchema.parse("3f1c2b9e-4a7d-4e21-9b0c-5d8e6f7a1b14")],
  label: "GitHub · inset/shelf #482",
  seq: 1,
};

describe(noteHere, () => {
  it("is the opening while the list shows the items from here", () => {
    expect(noteHere(HERE, true, null)).toBe(HERE);
  });

  it("is nothing once × took the chip off for this opening, so the note is plain", () => {
    expect(noteHere(HERE, true, 1)).toBeNull();
  });

  it("comes back with the next opening", () => {
    const next = { ...HERE, seq: 2 };

    expect(noteHere(next, true, 1)).toBe(next);
  });

  it("is nothing while the list shows everything, or the shelf opened beside no window items came from", () => {
    expect(noteHere(HERE, false, null)).toBeNull();
    expect(noteHere(null, true, null)).toBeNull();
  });
});

const uuid = (n: number) =>
  `3f1c2b9e-4a7d-4e21-9b0c-5d8e6f7a1b${String(n).padStart(2, "0")}`;

const env = (): OpEnv => {
  let next = 10;

  return {
    newItemId: () => ItemIdSchema.parse(uuid((next += 1))),
    newSectionId: () => SectionIdSchema.parse(uuid((next += 1))),
    now: () => new Date("2026-11-25T10:00:00.000Z"),
  };
};

/** Read as a stored source is, so a field a source gains later needs no word here. */
const PR = ContextSchema.parse({
  app: "Safari",
  title: "Fix the build",
  url: "https://github.com/acme/app/pull/12",
});

/** The notes the list shows with from:here in the search, as the shelf filters them. */
const listed = (opening: Opening, doc: ShelfDoc): readonly string[] =>
  onlyItems(
    groupItems(doc, FROM_HERE),
    new Set(hereWith(opening, doc).ids)
  ).flatMap((group) =>
    group.items.map((item) => (item.kind === "text" ? item.text : ""))
  );

describe("the last item from here archived while the list shows the items from here", () => {
  it("keeps the composer's chip, so the next note goes with the window and the list shows it", () => {
    const e = env();

    const held = applyOp(
      emptyShelf(SectionIdSchema.parse(uuid(1))),
      {
        context: PR,
        html: null,
        text: "from the pull request",
        type: "addText",
        via: "selection",
      },
      e,
      []
    ).doc;

    const opening = openingOf(held, PR, {
      filter: true,
      ids: itemsFrom(held, PR),
      label: "GitHub · acme/app #12",
      seq: 4,
    });

    const archived = applyOp(
      held,
      { ids: [...opening.here.ids], type: "archive" },
      e,
      []
    ).doc;

    const from = noteHere(hereWith(opening, archived), true, null);

    const after = applyOp(
      archived,
      typedNote(
        { here: from?.seq, text: "Ask about the flaky test", type: "compose" },
        opening
      ),
      e,
      []
    ).doc;

    expect({
      after: listed(opening, after),
      before: listed(opening, archived),
      chip: from?.label,
    }).toStrictEqual({
      after: ["Ask about the flaky test"],
      before: [],
      chip: "GitHub · acme/app #12",
    });
  });
});

describe(withoutStaleHere, () => {
  it("takes from:here out of the search when the shelf opens beside no window items came from, and keeps the other words", () => {
    expect(withoutStaleHere("from:here", null, true)).toBe("");
    expect(withoutStaleHere("build from:here", undefined, true)).toBe("build");
    expect(withoutStaleHere("Build FROM:Here", null, true)).toBe("Build");
  });

  it("leaves the search alone while there is an opening, or there never was one", () => {
    expect(withoutStaleHere("from:here", HERE, true)).toBeNull();
    expect(withoutStaleHere("from:here", null, false)).toBeNull();
    expect(withoutStaleHere("build", null, true)).toBeNull();
  });
});

describe(onlyFromHere, () => {
  it("is true while from:here is the whole search, however it was typed", () => {
    expect(onlyFromHere("from:here")).toBeTruthy();
    expect(onlyFromHere("FROM:HERE")).toBeTruthy();
    expect(onlyFromHere(" from:here ")).toBeTruthy();
  });

  it("is false with other words beside it, or without it", () => {
    expect(onlyFromHere("build from:here")).toBeFalsy();
    expect(onlyFromHere("build")).toBeFalsy();
    expect(onlyFromHere("   ")).toBeFalsy();
  });
});
