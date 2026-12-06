import { textEntry } from "@shared/fixtures/entries";
import { SectionIdSchema } from "@shared/shelf";
import type { ShelfItem } from "@shared/shelf";
import { describe, expect, it } from "vite-plus/test";

import { handoff, sectionRows, shownRows } from "./done-row";
import type { DoneMove } from "./done-row";

const section = SectionIdSchema.parse("00000000-0000-4000-8000-000000000001");

const entry = (n: number, done: boolean): ShelfItem => ({
  ...textEntry({
    createdAt: "2026-12-04T10:00:00.000Z",
    id: `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`,
    sectionId: section,
    text: `Item ${n}`,
  }),
  done,
});

const items = [
  entry(1, false),
  entry(2, true),
  entry(3, false),
  entry(4, true),
];

const one = entry(1, false).id;
const two = entry(2, false).id;
const three = entry(3, false).id;

const checkOff = (
  ids: readonly ShelfItem["id"][],
  rest: Partial<DoneMove> = {}
): DoneMove => ({
  done: true,
  ids,
  input: 0,
  keyboard: null,
  selected: null,
  shown: [one, two, three],
  ...rest,
});

const sectionOf = () => section;

const texts = (list: readonly ShelfItem[]): readonly string[] =>
  list.map(({ text }) => text);

describe(sectionRows, () => {
  it("puts the checked items under the Done row, each group in the section's own order", () => {
    const rows = sectionRows(items, false, false);

    expect(texts(rows.open)).toStrictEqual(["Item 1", "Item 3"]);
    expect(texts(rows.done)).toStrictEqual(["Item 2", "Item 4"]);
  });

  it("has nothing under a Done row once no item is checked, so none shows", () => {
    expect(sectionRows([entry(1, false)], true, false).done).toHaveLength(0);
  });
});

describe(shownRows, () => {
  it("leaves the checked items out until the Done row is expanded", () => {
    expect(texts(shownRows(sectionRows(items, false, false)))).toStrictEqual([
      "Item 1",
      "Item 3",
    ]);
    expect(texts(shownRows(sectionRows(items, true, false)))).toStrictEqual([
      "Item 1",
      "Item 3",
      "Item 2",
      "Item 4",
    ]);
  });

  it("shows a search's checked matches while the Done row is folded", () => {
    expect(texts(shownRows(sectionRows(items, false, true)))).toStrictEqual([
      "Item 1",
      "Item 3",
      "Item 2",
      "Item 4",
    ]);
  });
});

describe(handoff, () => {
  it("opens the next row in place of an open item folded away, with the keyboard on it", () => {
    expect(
      handoff(
        checkOff([two], {
          keyboard: { on: "row", row: two },
          selected: two,
        }),
        [one, three],
        sectionOf
      )
    ).toStrictEqual({ focus: { on: "row", row: three }, select: three });
  });

  it("hands a circle's keyboard to the next row's circle and leaves the open item open", () => {
    expect(
      handoff(
        checkOff([two], {
          keyboard: { on: "check", row: two },
          selected: one,
        }),
        [one, three],
        sectionOf
      )
    ).toStrictEqual({ focus: { on: "check", row: three }, select: undefined });
  });

  it("gives the keyboard to the Done row when no row is left", () => {
    expect(
      handoff(
        checkOff([one], {
          keyboard: { on: "row", row: one },
          selected: one,
          shown: [one],
        }),
        [],
        sectionOf
      )
    ).toStrictEqual({ focus: { doneRow: section }, select: null });
  });

  it("keeps the keyboard on a row that still shows, under an expanded Done row", () => {
    expect(
      handoff(
        checkOff([two], { keyboard: { on: "check", row: two } }),
        [one, three, two],
        sectionOf
      )
    ).toStrictEqual({ focus: { on: "check", row: two }, select: undefined });
  });

  it("leaves the keyboard where it is when no moved row had it, as after an Undo pressed from elsewhere", () => {
    expect(
      handoff(
        { ...checkOff([two]), done: false, shown: [one, three] },
        [one, two, three],
        sectionOf
      )
    ).toStrictEqual({ focus: null, select: undefined });
  });
});
