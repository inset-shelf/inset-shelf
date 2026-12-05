import { z } from "zod";

/**
 * Feedback for the Inset team, written like a note with "#feedback". It stays
 * on this computer, out of the shelf, until Send Feedback… opens the feedback
 * form with it; the person sends it from there.
 */

/** The word after "#" that offers Add as Feedback. */
export const FEEDBACK_TAG = "feedback";

/** What the "#" list says under Add as Feedback. */
export const FEEDBACK_HINT =
  "Goes to the Inset team when you choose Send Feedback. Nothing is sent before that.";

/** A query typed after "#" that is on its way to "feedback": f, fe, …, feedback. */
export const isFeedbackQuery = (query: string): boolean => {
  const typed = query.trim().toLowerCase();

  return typed !== "" && !/\s/u.test(typed) && FEEDBACK_TAG.startsWith(typed);
};

/** Send Feedback… with the number of notes waiting to go, as every menu shows it. */
export const sendFeedbackLabel = (count: number): string =>
  count > 0 ? `Send Feedback… (${count})` : "Send Feedback…";

const FeedbackNoteSchema = z.object({
  createdAt: z.string(),
  id: z.string().min(1).max(64),
  text: z.string().max(10_000),
});

export type FeedbackNote = z.infer<typeof FeedbackNoteSchema>;

const SentNoteSchema = FeedbackNoteSchema.extend({ sentAt: z.string() });

/** feedback.json beside the shelf: notes waiting to go, and those already put into the form. */
export const FeedbackFileSchema = z.object({
  pending: z.array(FeedbackNoteSchema).catch([]),
  sent: z.array(SentNoteSchema).catch([]),
});

export type FeedbackFile = z.infer<typeof FeedbackFileSchema>;

export const EMPTY_FEEDBACK: FeedbackFile = { pending: [], sent: [] };

/** How much text one Send puts in the form's link; the rest waits for the next Send. */
export const FEEDBACK_LINK_CHARS = 6000;

const SEPARATOR = "\n\n";

/**
 * The waiting notes that fit in one link, oldest first, joined for the form's
 * text field. A single note longer than the limit is cut to fit.
 */
export interface FeedbackBatch {
  readonly text: string;
  readonly ids: readonly string[];
}

export const feedbackBatch = (
  pending: readonly FeedbackNote[],
  limit: number = FEEDBACK_LINK_CHARS
): FeedbackBatch => {
  const parts: string[] = [];
  const ids: string[] = [];
  let used = 0;

  for (const note of pending) {
    const text = note.text.trim();
    const extra = (parts.length === 0 ? 0 : SEPARATOR.length) + text.length;

    if (parts.length > 0 && used + extra > limit) {
      break;
    }

    parts.push(parts.length === 0 ? text.slice(0, limit) : text);
    ids.push(note.id);
    used += extra;
  }

  return { ids, text: parts.join(SEPARATOR) };
};
