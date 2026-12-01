import type { SectionSummary } from "@shared/contracts";
import { sectionTag, TEXT_MAX } from "@shared/shelf";
import type { SectionId } from "@shared/shelf";

/** Strips a trailing #tag and names its section; null when nothing is left to save. */
export const resolveSubmit = (
  markdown: string,
  sections: readonly SectionSummary[],
  canSubmitEmpty: boolean
): { readonly markdown: string; readonly sectionId?: SectionId } | null => {
  const found = sectionTag(markdown, sections);

  if (found === null) {
    return { markdown: markdown.slice(0, TEXT_MAX) };
  }

  return found.text === "" && !canSubmitEmpty
    ? null
    : { markdown: found.text.slice(0, TEXT_MAX), sectionId: found.sectionId };
};
