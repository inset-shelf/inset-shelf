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

const SEPARATOR = "\n\n";

/**
 * The waiting notes that go into one link, oldest first, joined for the form's
 * text field. `rest` is what didn't fit of a single note too long for the
 * link; it stays waiting for the next Send.
 */
export interface FeedbackBatch {
  readonly text: string;
  readonly ids: readonly string[];
  readonly rest: string;
}

export const NO_BATCH: FeedbackBatch = { ids: [], rest: "", text: "" };

/** The longest start of `text` that still fits, found by halving. */
const longestFit = (text: string, fits: (text: string) => boolean): number => {
  let low = 0;
  let high = text.length;

  while (low < high) {
    const middle = Math.ceil((low + high) / 2);

    if (fits(text.slice(0, middle))) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }

  // Never split an emoji or other pair of UTF-16 halves.
  return /[\uD800-\uDBFF]$/u.test(text.slice(0, low)) ? low - 1 : low;
};

/**
 * `fits` says whether a text still fits the link: on Windows a link opened in
 * the browser must stay under about 2,000 characters once encoded.
 */
export const feedbackBatch = (
  pending: readonly FeedbackNote[],
  fits: (text: string) => boolean
): FeedbackBatch => {
  const [first, ...others] = pending;

  if (first === undefined) {
    return NO_BATCH;
  }

  const head = first.text.trim();

  if (!fits(head)) {
    const cut = longestFit(head, fits);

    return cut === 0
      ? NO_BATCH
      : {
          ids: [first.id],
          rest: head.slice(cut).trim(),
          text: head.slice(0, cut),
        };
  }

  const ids = [first.id];
  let text = head;

  for (const note of others) {
    const next = `${text}${SEPARATOR}${note.text.trim()}`;

    if (!fits(next)) {
      break;
    }

    ids.push(note.id);
    text = next;
  }

  return { ids, rest: "", text };
};
