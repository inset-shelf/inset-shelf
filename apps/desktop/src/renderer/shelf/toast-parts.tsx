import { isCodeCapture } from "@shared/code-editors";
import { entryName, hasWords } from "@shared/entry";
import type { ShelfItem } from "@shared/shelf";
import { use } from "react";
import type { ReactNode } from "react";

import { KnownEditors } from "./known-editors";
import { Markdown } from "./markdown";

// What the shelf's toasts share (shelf-app.tsx, attach-files.tsx): how long they stay, and the one line a toast with Undo reads.

/** How long a confirmation toast stays: long enough to read, short enough to forget. */
export const NOTICE_MS = 1800;

/** How long a toast with Undo stays. */
export const UNDO_VISIBLE_MS = 6000;

const ignoreLink = (): void => undefined;

/** An entry's words for a toast, formatted as on its card, else its name as its row names it, cut to one line. Captured code is never read as Markdown, so it reads as typed. */
export const Excerpt = ({ item }: { readonly item: ShelfItem }) =>
  hasWords(item) && !isCodeCapture(item, use(KnownEditors)) ? (
    <Markdown
      className="line-clamp-1 break-all"
      interactive={false}
      onOpenLink={ignoreLink}
      text={item.text}
    />
  ) : (
    <span className="line-clamp-1 break-all">{entryName(item)}</span>
  );

/**
 * A toast with Undo on one line, as every notice reads: what happened, then
 * what it happened to in quotes, as `Deleted “Book the movers”`. The pill
 * grows to fit the shelf, then the name is cut short; the quotes stay.
 */
export const UndoLine = ({
  children,
  said,
}: {
  readonly children: ReactNode;
  readonly said: string;
}) => (
  <span className="flex min-w-0">
    <span className="shrink-0 whitespace-pre">{said} “</span>
    <span className="min-w-0">{children}</span>
    <span className="shrink-0">”</span>
  </span>
);
