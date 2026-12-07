import { hasDetails } from "@shared/capture-details";
import type { CaptureDetails } from "@shared/capture-details";
import type {
  CaptureDraft,
  CaptureWindowChoice,
  ComposerAttachment,
  NoteSection,
} from "@shared/contracts";

/**
 * A Quick Capture draft put aside when an action (attach, drawing, link, screenshot) hid the window. It
 * comes back on the next open that brings no new selection; Save or Dismiss of that capture ends it.
 */
export interface CaptureStash<Selection, Source = unknown, Linked = unknown> {
  readonly text: string;
  readonly details: CaptureDetails | null;
  readonly selection: Selection | null;
  /** Where the capture was opened from; null once its chip was removed. Absent when none was read. */
  readonly source?: Source | null;
  /** Windows linked to the note, waiting to be saved with it. */
  readonly windows?: readonly Linked[];
  /** The section picked for this note, which comes back with it. */
  readonly section?: NoteSection;
  /** Pictures waiting beside the note; main holds them by id. */
  readonly attachments?: readonly ComposerAttachment[];
}

/** What the page held when the action hid it, its pictures named by id. */
export interface PageDraft {
  readonly text: string;
  readonly details: CaptureDetails | null;
  readonly keepSelection: boolean;
  readonly attachments?: readonly string[];
  readonly section?: NoteSection | null | undefined;
  /** False when the source chip was removed. */
  readonly keepSource?: boolean | undefined;
  /** The linked windows the page still shows, by id. */
  readonly windows?: readonly CaptureWindowChoice[] | undefined;
}

/**
 * The stash once `draft` is put aside. A capture opened from the stash replaces it, even when emptied;
 * any other only when it holds something, so a stash waiting behind a new selection is kept.
 */
export const nextStash = <Selection, Source = unknown, Linked = unknown>(
  current: CaptureStash<Selection, Source, Linked> | null,
  {
    attachments = [],
    draft,
    fromStash,
    selection,
    source,
    windows = [],
  }: {
    /** The pictures `draft` names, as main holds them. */
    readonly attachments?: readonly ComposerAttachment[];
    readonly draft: PageDraft;
    readonly fromStash: boolean;
    readonly selection: Selection | null;
    /** Where the capture was opened from: kept with the draft unless its chip was removed. Alone it is no draft. */
    readonly source?: Source | null;
    /** The windows `draft` keeps, as main holds them. */
    readonly windows?: readonly Linked[];
  }
): CaptureStash<Selection, Source, Linked> | null => {
  const filled = draft.details !== null && hasDetails(draft.details);

  // Keeping bullets as note text is worth bringing back with the words, though it is no draft alone.
  const details =
    filled || draft.details?.keepBullets === true ? draft.details : null;

  const kept = draft.keepSelection ? selection : null;

  if (
    draft.text.trim() === "" &&
    !filled &&
    kept === null &&
    attachments.length === 0 &&
    windows.length === 0
  ) {
    return fromStash ? null : current;
  }

  let stash: CaptureStash<Selection, Source, Linked> = {
    details,
    selection: kept,
    text: draft.text,
  };

  if (attachments.length > 0) {
    stash = { ...stash, attachments };
  }

  if (source !== undefined) {
    stash = { ...stash, source: draft.keepSource === false ? null : source };
  }

  if (windows.length > 0) {
    stash = { ...stash, windows };
  }

  const section = draft.section ?? null;

  return section === null ? stash : { ...stash, section };
};

/** The draft a capture opened from `stash` shows. */
export const stashedDraft = (stash: CaptureStash<unknown>): CaptureDraft => {
  let draft: CaptureDraft = { details: stash.details, text: stash.text };

  if (stash.attachments !== undefined && stash.attachments.length > 0) {
    draft = { ...draft, attachments: stash.attachments };
  }

  // A chip removed before the action stays removed.
  if (stash.source === null) {
    draft = { ...draft, keepSource: false };
  }

  return stash.section === undefined
    ? draft
    : { ...draft, section: stash.section };
};

/**
 * The saved-item stash, and the item its draft adds to, after a put-aside: a draft that left the
 * stash as it was leaves it its own item's, so another item's empty editor can't claim it.
 */
export const putAsideFor = <Stash, Item>(
  held: { readonly item: Item | undefined; readonly stash: Stash | null },
  next: Stash | null,
  item: Item
): { readonly item: Item | undefined; readonly stash: Stash | null } => {
  if (next === held.stash) {
    return held;
  }

  return next === null
    ? { item: undefined, stash: null }
    : { item, stash: next };
};
