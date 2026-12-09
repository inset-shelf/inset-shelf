import { z } from "zod";

/**
 * Feedback for the Inset team goes through the feedback page on the Inset
 * Shelf site: Send Feedback… opens it, and the person sends it from there.
 * Inset keeps no feedback of its own. All it keeps, in feedback.json beside
 * the shelf, is the random code each Send carried, so What's new can say "You
 * asked for this", and notes an earlier version saved with "#feedback" until
 * the next Send hands them to the page.
 */

/** Send Feedback… with the number of notes an earlier version saved still waiting to go, as every menu shows it. */
export const sendFeedbackLabel = (count: number): string =>
  count > 0 ? `Send Feedback… (${count})` : "Send Feedback…";

/**
 * Letters and digits that can't be mistaken for each other: no 0, O, 1 or I.
 * 32 of them, so each random byte picks one evenly.
 */
const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

const CODE_LENGTH = 6;

/** A feedback code as the feedback page accepts it: FB- and 4 to 8 letters or digits. */
const FEEDBACK_CODE = /^FB-[A-Z0-9]{4,8}$/u;

/**
 * A new random code for one Send, e.g. FB-7K3Q9M. It goes with the feedback
 * to the Inset team; when a change ships because of it, the release notes list
 * it, and only this computer knows whose it is.
 */
export const newFeedbackCode = (): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));

  return `FB-${Array.from(bytes, (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join("")}`;
};

const FeedbackNoteSchema = z.object({
  // Notes saved before codes existed get one as they are read.
  code: z
    .string()
    .regex(FEEDBACK_CODE)
    .catch(() => newFeedbackCode()),
  createdAt: z.string(),
  id: z.string().min(1).max(64),
  text: z.string().max(10_000),
});

export type FeedbackNote = z.infer<typeof FeedbackNoteSchema>;

/** A code a Send carried, kept without the words that went with it. */
const SentCodeSchema = z.object({
  code: z.string().regex(FEEDBACK_CODE),
  sentAt: z.string(),
});

export type SentCode = z.infer<typeof SentCodeSchema>;

/** The most codes kept: the oldest go first. */
export const MAX_SENT_CODES = 500;

/**
 * feedback.json beside the shelf: notes an earlier version saved with
 * "#feedback" that haven't gone yet, and the codes of what was sent. An
 * earlier version also kept the words of sent notes; only their codes stay.
 */
export const FeedbackFileSchema = z
  .object({
    codes: z.array(z.unknown()).catch([]),
    pending: z.array(FeedbackNoteSchema).catch([]),
    sent: z.array(z.unknown()).catch([]),
  })
  .transform(({ codes, pending, sent }) => {
    const kept = [...sent, ...codes].flatMap((entry) => {
      const parsed = SentCodeSchema.safeParse(entry);

      return parsed.success ? [parsed.data] : [];
    });

    const unique = kept.filter(
      (entry, index) =>
        kept.findIndex((other) => other.code === entry.code) === index
    );

    return { codes: unique.slice(-MAX_SENT_CODES), pending };
  });

export type FeedbackFile = z.output<typeof FeedbackFileSchema>;

export const EMPTY_FEEDBACK: FeedbackFile = { codes: [], pending: [] };

/** One note as Send Feedback's link carries it: its text, and its code beside it. */
export type BatchNote = Pick<FeedbackNote, "code" | "id" | "text">;

/**
 * The waiting notes that go into one link, oldest first, each with its own
 * code, so the form shows them apart and the inbox keeps them apart. `rest` is
 * what didn't fit of a single note too long for the link; it stays waiting for
 * the next Send, under the same code.
 */
export interface FeedbackBatch {
  readonly notes: readonly BatchNote[];
  readonly rest: string;
}

export const NO_BATCH: FeedbackBatch = { notes: [], rest: "" };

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
 * `fits` says whether these notes still fit the link: on Windows a link opened
 * in the browser must stay under about 2,000 characters once encoded.
 */
export const feedbackBatch = (
  pending: readonly FeedbackNote[],
  fits: (notes: readonly BatchNote[]) => boolean
): FeedbackBatch => {
  const [first, ...others] = pending.map(({ code, id, text }) => ({
    code,
    id,
    text: text.trim(),
  }));

  if (first === undefined) {
    return NO_BATCH;
  }

  if (!fits([first])) {
    const cut = longestFit(first.text, (text) => fits([{ ...first, text }]));

    return cut === 0
      ? NO_BATCH
      : {
          notes: [{ ...first, text: first.text.slice(0, cut) }],
          rest: first.text.slice(cut).trim(),
        };
  }

  const notes = [first];

  for (const note of others) {
    if (!fits([...notes, note])) {
      break;
    }

    notes.push(note);
  }

  return { notes, rest: "" };
};
