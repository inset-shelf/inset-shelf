import { textEntry } from "@shared/fixtures/entries";
import { SectionIdSchema } from "@shared/shelf";
import type { ShelfItem } from "@shared/shelf";
import { describe, expect, it } from "vite-plus/test";

import { sectionRows, shownRows } from "./done-row";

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
