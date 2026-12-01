import { hasDetails } from "@shared/capture-details";
import type { CaptureDetails } from "@shared/capture-details";
import type { CaptureDraft } from "@shared/contracts";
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
}

/** What the page held when the action hid it. */
export interface PageDraft {
  readonly text: string;
  readonly details: CaptureDetails | null;
  readonly keepSelection: boolean;
}

/**
 * The stash once `draft` is put aside. A capture opened from the stash replaces it, even when emptied;
 * any other only when it holds something, so a stash waiting behind a new selection is kept.
 */
export const nextStash = <Selection>(
  current: CaptureStash<Selection> | null,
  {
    draft,
    fromStash,
    sectionId,
    selection,
  }: {
    readonly draft: PageDraft;
    readonly fromStash: boolean;
    readonly sectionId?: SectionId | undefined;
    readonly selection: Selection | null;
  }
): CaptureStash<Selection> | null => {
  const details =
    draft.details !== null && hasDetails(draft.details) ? draft.details : null;

  const kept = draft.keepSelection ? selection : null;

  if (draft.text.trim() === "" && details === null && kept === null) {
    return fromStash ? null : current;
  }

  const stash = { details, selection: kept, text: draft.text };

  return sectionId === undefined ? stash : { ...stash, sectionId };
};

/** The draft a capture opened from `stash` shows. */
export const stashedDraft = (stash: CaptureStash<unknown>): CaptureDraft => ({
  details: stash.details,
  text: stash.text,
});
