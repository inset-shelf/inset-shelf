import type { SectionSummary } from "@shared/contracts";
import { FEEDBACK_TAG, isFeedbackQuery } from "@shared/feedback";

import { canCreateSection, filterSections } from "./section-filter";

export interface HashMention {
  /** Index of the `#` character in the composer text. */
  readonly start: number;
  /** Text typed after `#` (never starts with whitespace). */
  readonly query: string;
}

export interface HashSuggestions {
  readonly mention: HashMention;
  readonly rows: readonly {
    readonly index: number;
    readonly section: SectionSummary;
  }[];
  readonly create: boolean;
  /**
   * "#f…" on its way to "#feedback": Add as Feedback, after the sections that
   * match, so "#f" then Return still picks a section such as Finance.
   */
  readonly feedback: boolean;
}

/** How many choices the list shows: the sections, Add as Feedback, then Create. */
export const optionCount = (suggestions: HashSuggestions): number =>
  suggestions.rows.length +
  (suggestions.feedback ? 1 : 0) +
  (suggestions.create ? 1 : 0);

/** Where Add as Feedback sits in the list: right after the sections. */
export const feedbackIndex = (suggestions: HashSuggestions): number =>
  suggestions.rows.length;

/** What the choice at `index` is, in the order the list shows them. */
export const optionAt = (
  suggestions: HashSuggestions,
  index: number
):
  | { readonly kind: "feedback" }
  | { readonly kind: "section"; readonly section: SectionSummary }
  | { readonly kind: "create" }
  | null => {
  const row = suggestions.rows[index];

  if (row !== undefined) {
    return { kind: "section", section: row.section };
  }

  if (suggestions.feedback && index === feedbackIndex(suggestions)) {
    return { kind: "feedback" };
  }

  return suggestions.create && index === optionCount(suggestions) - 1
    ? { kind: "create" }
    : null;
};

// A `#` at the start of a line or after whitespace, optionally followed by non-whitespace text without another `#`.
const HASH_MENTION = /(?:^|\s)(?<token>#(?:[^\s#][^#]*)?)$/u;

/** Finds an active `#query` token at the end of the composer text, or null when none is open. */
export const findHashMention = (text: string): HashMention | null => {
  const lineStart = text.lastIndexOf("\n") + 1;
  const line = text.slice(lineStart);
  const token = HASH_MENTION.exec(line)?.groups?.token;

  if (token === undefined) {
    return null;
  }

  return {
    query: token.slice(1),
    start: text.length - token.length,
  };
};

/**
 * Sections to suggest while typing `#...`, or null when the menu should stay closed
 * (e.g. no active `#`, prose after an unmatched hashtag, or no options at all).
 */
export const hashSuggestions = (
  text: string,
  sections: readonly SectionSummary[],
  allowCreate: boolean,
  allowFeedback = false
): HashSuggestions | null => {
  const mention = findHashMention(text);

  if (mention === null) {
    return null;
  }

  const needle = mention.query.toLowerCase();
  const matched = filterSections(sections, mention.query);
  const hasSpace = /\s/u.test(mention.query);

  if (hasSpace && matched.length === 0) {
    return null;
  }

  // Put an exact name match first so Enter picks `#Work` over `#Work notes`.
  const rows = matched.toSorted((a, b) => {
    const aExact = a.section.name.toLowerCase() === needle ? 0 : 1;
    const bExact = b.section.name.toLowerCase() === needle ? 0 : 1;

    return aExact - bExact;
  });

  const feedback = allowFeedback && isFeedbackQuery(mention.query);

  // "#feedback" is Add as Feedback, not a new section of that name.
  const create =
    allowCreate &&
    !hasSpace &&
    canCreateSection(sections, mention.query) &&
    !(allowFeedback && mention.query.trim().toLowerCase() === FEEDBACK_TAG);

  if (rows.length === 0 && !create && !feedback) {
    return null;
  }

  return { create, feedback, mention, rows };
};

/** Removes the active `#query` token from `text`, trimming spaces right before it. */
export const stripHashMention = (text: string, mention: HashMention): string =>
  text.slice(0, mention.start).trimEnd();
