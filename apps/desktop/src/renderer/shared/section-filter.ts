import type { SectionSummary } from "@shared/contracts";

/**
 * Case-insensitive substring match on the name, an exact name first, so
 * Return picks "Work" over "Work notes" in the section button's list and
 * after "#" alike. The unfiltered index keeps ⌘1–9 hints stable.
 */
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

  const exact = (row: { readonly section: SectionSummary }): number =>
    needle !== "" && row.section.name.toLowerCase() === needle ? 0 : 1;

  return rows.toSorted((a, b) => exact(a) - exact(b));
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
