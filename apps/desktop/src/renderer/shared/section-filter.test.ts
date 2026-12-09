import type { SectionSummary } from "@shared/contracts";
import { SectionIdSchema } from "@shared/shelf";
import { describe, expect, it } from "vite-plus/test";

import {
  canCreateSection,
  filterSections,
  moveHighlight,
} from "./section-filter";

const section = (name: string): SectionSummary => ({
  id: SectionIdSchema.parse(crypto.randomUUID()),
  name,
});

const sections = [section("Inbox"), section("Work notes"), section("Reading")];

describe(filterSections, () => {
  it("returns everything for an empty query", () => {
    expect(filterSections(sections, "  ")).toHaveLength(3);
  });

  it("matches case-insensitively and keeps the unfiltered index", () => {
    expect(
      filterSections(sections, "NOTE").map((row) => row.index)
    ).toStrictEqual([1]);
    expect(
      filterSections(sections, "in").map((row) => row.index)
    ).toStrictEqual([0, 2]);
  });

  it("puts an exact name first, for the section button and # alike", () => {
    const work = [section("Work notes"), section("Inbox"), section("Work")];

    expect(
      filterSections(work, "work").map((row) => row.section.name)
    ).toStrictEqual(["Work", "Work notes"]);
  });
});

describe(canCreateSection, () => {
  it("offers a new name only", () => {
    expect(canCreateSection(sections, "")).toBeFalsy();
    expect(canCreateSection(sections, "inbox")).toBeFalsy();
    expect(canCreateSection(sections, "Ideas")).toBeTruthy();
  });
});

describe(moveHighlight, () => {
  it("wraps both ways", () => {
    expect(moveHighlight(2, 1, 3)).toBe(0);
    expect(moveHighlight(0, -1, 3)).toBe(2);
    expect(moveHighlight(0, 1, 0)).toBe(0);
  });
});
