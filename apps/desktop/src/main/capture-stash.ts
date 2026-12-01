import { hasDetails } from "@shared/capture-details";
import type { CaptureDetails } from "@shared/capture-details";
import type { CaptureDraft, ComposerAttachment } from "@shared/contracts";
import type { SectionId } from "@shared/shelf";

/**
 * A Quick Capture draft put aside when an action (attach, drawing, link, screenshot) hid the window. It
 * comes back on the next open that brings no new selection; Save or Dismiss of that capture ends it.
 */
export interface CaptureStash<Selection> {
  readonly text: string;
  readonly details: CaptureDetails | null;
  readonly selection: Selection | null;
  readonly sectionId?: SectionId;
  /** Pictures waiting beside the note; main holds them by id. */
  readonly attachments?: readonly ComposerAttachment[];
}

/** What the page held when the action hid it, its pictures named by id. */
export interface PageDraft {
  readonly text: string;
  readonly details: CaptureDetails | null;
  readonly keepSelection: boolean;
  readonly attachments?: readonly string[];
}

/**
 * The stash once `draft` is put aside. A capture opened from the stash replaces it, even when emptied;
 * any other only when it holds something, so a stash waiting behind a new selection is kept.
 */
export const nextStash = <Selection>(
  current: CaptureStash<Selection> | null,
  {
    attachments = [],
    draft,
    fromStash,
    sectionId,
    selection,
  }: {
    /** The pictures `draft` names, as main holds them. */
    readonly attachments?: readonly ComposerAttachment[];
    readonly draft: PageDraft;
    readonly fromStash: boolean;
    readonly sectionId?: SectionId | undefined;
    readonly selection: Selection | null;
  }
): CaptureStash<Selection> | null => {
  const details =
    draft.details !== null && hasDetails(draft.details) ? draft.details : null;

  const kept = draft.keepSelection ? selection : null;

  if (
    draft.text.trim() === "" &&
    details === null &&
    kept === null &&
    attachments.length === 0
  ) {
    return fromStash ? null : current;
  }

  let stash: CaptureStash<Selection> = {
    details,
    selection: kept,
    text: draft.text,
  };

  if (attachments.length > 0) {
    stash = { ...stash, attachments };
  }

  return sectionId === undefined ? stash : { ...stash, sectionId };
};

/** The draft a capture opened from `stash` shows. */
export const stashedDraft = (stash: CaptureStash<unknown>): CaptureDraft => {
  const draft: CaptureDraft = { details: stash.details, text: stash.text };

  return stash.attachments === undefined || stash.attachments.length === 0
    ? draft
    : { ...draft, attachments: stash.attachments };
};
