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
 * The note saved while the field stayed editable: what it held goes, and whatever was typed or added
 * since stays, so a slow save never takes the next note with it.
 */
export const settleNote = (sent: NoteState, now: NoteState): Settled => {
  let text: string | null = null;

  if (now.text === sent.text) {
    text = "";
  } else if (now.text.startsWith(sent.text)) {
    // Typed after the saved words: only that part is kept.
    text = now.text.slice(sent.text.length).trimStart();
  }

  return {
    clearDetails: now.details === sent.details,
    clearSection: now.noteSection === sent.noteSection,
    savedAttachments: sent.attachments,
    text,
  };
};
