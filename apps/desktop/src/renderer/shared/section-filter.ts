import type { SectionSummary } from "@shared/contracts";

/** Case-insensitive substring match on the name; the unfiltered index keeps ⌘1–9 hints stable. */
export const filterSections = (
  sections: readonly SectionSummary[],
  query: string
): readonly { readonly index: number; readonly section: SectionSummary }[] => {
  const needle = query.trim().toLowerCase();

  const rows: { readonly index: number; readonly section: SectionSummary }[] =
    [];

  for (const [index, section] of sections.entries()) {
    if (section.name.toLowerCase().includes(needle)) {
      rows.push({ index, section });
    }
  }

  return rows;
};

/** Whether "Create section" is offered: a query that names no existing section. */
export const canCreateSection = (
  sections: readonly SectionSummary[],
  query: string
): boolean => {
  const name = query.trim().toLowerCase();

  return (
    name !== "" &&
    !sections.some((section) => section.name.toLowerCase() === name)
  );
};

/** Moves the highlight by `delta` through `count` rows, wrapping at both ends. */
export const moveHighlight = (
  current: number,
  delta: number,
  count: number
): number => (count === 0 ? 0 : (current + delta + count) % count);
