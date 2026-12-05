import { createLiveEdits } from "./live-edits";

// Only the shelf window has this bridge. The archive window reuses the shelf's rows (and so imports this
// module) but never edits text: there the count goes nowhere, and calling shelfBridge() here would throw
// before the archive page could render at all.
const api = window.insetShelf;

/** The shelf page's text edits still on their way to main. */
export const liveEdits = createLiveEdits({
  onCount: (count) => {
    api?.drafts(count);
  },
  setTimer: (run, ms) => {
    const timer = setTimeout(run, ms);

    return () => {
      clearTimeout(timer);
    };
  },
});

// A fresh page says it holds nothing yet: main keeps the count a crashed or reloaded page left until then (Round 8).
api?.drafts(0);

// Quitting: every waiting edit goes to main first, then the answer, over the same channel.
api?.on("settle", (seq) => {
  liveEdits.flushAll();
  api.settled(seq);
});

/** Each item's open words fields, in its row and its details: what main will hold once one is left, or undefined before its first key. */
const fields = new Map<string, Set<() => string | undefined>>();

/** An item's words field opened; the returned function closes it. */
export const openWords = (
  id: string,
  words: () => string | undefined
): (() => void) => {
  const open = fields.get(id) ?? new Set();

  fields.set(id, open.add(words));

  return () => {
    open.delete(words);

    if (open.size === 0) {
      fields.delete(id);
    }
  };
};

/** The words typed in an item's open field, as main will hold them, ahead of main's echo; undefined when none is open or nothing was typed. */
export const wordsTyped = (id: string): string | undefined =>
  [...(fields.get(id) ?? [])]
    .map((words) => words())
    .find((words) => words !== undefined);
