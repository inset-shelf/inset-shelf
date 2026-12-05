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

/** Each item's open words fields, in its row and its details: each leaves its field as ⌘↩ does, giving the words main will hold, or undefined before its first key. */
const fields = new Map<string, Set<() => string | undefined>>();

/** An item's words field opened; the returned function closes it. */
export const openWords = (
  id: string,
  leave: () => string | undefined
): (() => void) => {
  const open = fields.get(id) ?? new Set();

  fields.set(id, open.add(leave));

  return () => {
    open.delete(leave);

    if (open.size === 0) {
      fields.delete(id);
    }
  };
};

/** Leaves an item's open words fields as ⌘↩ does: the words main will hold, ahead of main's echo; undefined when none is open or nothing was typed. */
export const leaveWords = (id: string): string | undefined =>
  [...(fields.get(id) ?? [])]
    .map((leave) => leave())
    .find((words) => words !== undefined);
