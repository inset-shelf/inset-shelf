/** What a note field held: the words, its details and section as JSON, and its pictures' ids. */
export interface NoteState {
  readonly text: string;
  readonly details: string;
  readonly noteSection: string;
  readonly attachments: readonly string[];
}

/** What to take out of the field once a save has succeeded; `text` null leaves the words as they are. */
export interface Settled {
  readonly text: string | null;
  readonly clearDetails: boolean;
  readonly clearSection: boolean;
  readonly savedAttachments: readonly string[];
}

/**
 * The note saved while the field stayed editable: what it held goes, and whatever was typed or changed
 * since stays, so a slow save never takes the next note with it.
 */
export const settleNote = (sent: NoteState, now: NoteState): Settled => {
  // Words that changed during the save stay whole: a shared start can't tell an addition from a
  // replacement, and keeping a repeated phrase costs less than dropping words the user kept.
  const text = now.text === sent.text ? "" : null;

  return {
    clearDetails: now.details === sent.details,
    clearSection: now.noteSection === sent.noteSection,
    savedAttachments: sent.attachments,
    text,
  };
};
