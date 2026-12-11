import { hasDetails } from "@shared/capture-details";
import type { CaptureDetails } from "@shared/capture-details";
import type {
  CaptureDraft,
  CaptureWindowChoice,
  ComposerAttachment,
  ComposerFile,
  NoteSection,
} from "@shared/contracts";
import { ATTACHMENTS_MAX } from "@shared/shelf";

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
  /** Files picked with Attach Files; main holds their paths by id. */
  readonly files?: readonly ComposerFile[];
}

/** What the page held when the action hid it, its pictures named by id. */
export interface PageDraft {
  readonly text: string;
  readonly details: CaptureDetails | null;
  readonly keepSelection: boolean;
  readonly attachments?: readonly string[];
  /** The waiting files the page still shows, by id. */
  readonly files?: readonly string[] | undefined;
  readonly section?: NoteSection | null | undefined;
  /** False when the source chip was removed. */
  readonly keepSource?: boolean | undefined;
  /** The linked windows the page still shows, by id. */
  readonly windows?: readonly CaptureWindowChoice[] | undefined;
}

/** Nothing to bring back: no words, details, kept selection, pictures, files or windows. */
const holdsNothing = (
  draft: PageDraft,
  filled: boolean,
  keptSelection: boolean,
  lists: readonly (readonly unknown[])[]
): boolean =>
  draft.text.trim() === "" &&
  !filled &&
  !keptSelection &&
  lists.every((list) => list.length === 0);

/**
 * The stash once `draft` is put aside. A capture opened from the stash replaces it, even when emptied;
 * any other only when it holds something, so a stash waiting behind a new selection is kept.
 */
export const nextStash = <Selection, Source = unknown, Linked = unknown>(
  current: CaptureStash<Selection, Source, Linked> | null,
  {
    attachments = [],
    files = [],
    draft,
    fromStash,
    selection,
    source,
    windows = [],
  }: {
    /** The pictures `draft` names, as main holds them. */
    readonly attachments?: readonly ComposerAttachment[];
    /** The files `draft` names, as main holds them. */
    readonly files?: readonly ComposerFile[];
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
    holdsNothing(draft, filled, kept !== null, [attachments, files, windows])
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

  if (files.length > 0) {
    stash = { ...stash, files };
  }

  if (windows.length > 0) {
    stash = { ...stash, windows };
  }

  if (source !== undefined) {
    stash = { ...stash, source: draft.keepSource === false ? null : source };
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

  if (stash.files !== undefined && stash.files.length > 0) {
    draft = { ...draft, files: stash.files };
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

/** How many pictures a stash holds, for `joinPlace`; null for none. */
export const picturesIn = (
  stash: { readonly attachments?: readonly unknown[] } | null
): { readonly pictures: number } | null =>
  stash === null ? null : { pictures: stash.attachments?.length ?? 0 };

/** Where a picture or file that arrives for Quick Capture goes. */
export type JoinPlace =
  | { readonly kind: "open" }
  | { readonly kind: "waiting"; readonly editing: boolean }
  | { readonly kind: "fresh" }
  | { readonly kind: "full" };

/**
 * A screenshot, drawing or file that arrives for Quick Capture joins the note being written: the
 * capture that shows (its page takes it in its own fields), else the draft the next open brings
 * back (a saved item's first, as `openCapture` brings it), else a draft of its own. Never past the
 * pictures a note holds, and never by putting aside a draft it then rebuilds.
 */
export const joinPlace = ({
  adding,
  captureStash,
  editStash,
  open,
}: {
  readonly adding: { readonly pictures: number };
  /** The capture that shows, as its page answered; null when none shows. */
  readonly open: { readonly pictures: number } | null;
  readonly editStash: { readonly pictures: number } | null;
  readonly captureStash: { readonly pictures: number } | null;
}): JoinPlace => {
  const into = open ?? editStash ?? captureStash;

  if (into === null) {
    return { kind: "fresh" };
  }

  if (into.pictures + adding.pictures > ATTACHMENTS_MAX) {
    return { kind: "full" };
  }

  return open === null
    ? { editing: editStash !== null, kind: "waiting" }
    : { kind: "open" };
};

/** The stash once what arrived joins it, or the draft it starts: its picture, files, where it was taken and the words typed on the preview. */
export const joinedStash = <Selection, Source = unknown, Linked = unknown>(
  stash: CaptureStash<Selection, Source, Linked> | null,
  {
    attachments = [],
    files = [],
    source,
    text = "",
  }: {
    readonly attachments?: readonly ComposerAttachment[];
    readonly files?: readonly ComposerFile[];
    /** Where a new draft was taken; a draft that waits keeps its own. */
    readonly source?: Source | null;
    readonly text?: string;
  }
): CaptureStash<Selection, Source, Linked> => {
  let base: CaptureStash<Selection, Source, Linked> = stash ?? {
    details: null,
    selection: null,
    text: "",
  };

  if (stash === null && source !== undefined) {
    base = { ...base, source };
  }

  let joined: CaptureStash<Selection, Source, Linked> = {
    ...base,
    text: `${base.text}${text}`,
  };

  const pictures = [...(base.attachments ?? []), ...attachments];
  const waitingFiles = [...(base.files ?? []), ...files];

  if (pictures.length > 0) {
    joined = { ...joined, attachments: pictures };
  }

  if (waitingFiles.length > 0) {
    joined = { ...joined, files: waitingFiles };
  }

  return joined;
};
