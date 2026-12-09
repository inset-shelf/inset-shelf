import path from "node:path";

import {
  EMPTY_FEEDBACK,
  feedbackBatch,
  FeedbackFileSchema,
  MAX_SENT_CODES,
} from "@shared/feedback";
import type {
  BatchNote,
  FeedbackBatch,
  FeedbackFile,
  FeedbackNote,
} from "@shared/feedback";

import type { StoreFs } from "./shelf-store";

export interface FeedbackStore {
  /** Notes an earlier version saved with "#feedback", waiting for Send Feedback…, oldest first. */
  readonly pending: () => readonly FeedbackNote[];
  /** The waiting notes that fit in one link; nothing changes until markSent. */
  readonly nextBatch: (
    fits: (notes: readonly BatchNote[]) => boolean
  ) => FeedbackBatch;
  /**
   * Drops a batch's notes once the form has opened with them, and keeps only
   * their codes; what didn't fit of a cut note keeps waiting.
   */
  readonly markSent: (batch: FeedbackBatch) => Promise<void>;
  /** Keeps the code a plain Send Feedback… carried, once the page has opened with it. */
  readonly keepCode: (code: string) => Promise<void>;
  /** Whether this person sent feedback with this code. */
  readonly isYours: (code: string) => boolean;
}

const serialize = (feedback: FeedbackFile): string =>
  `${JSON.stringify(feedback, null, 2)}\n`;

const readFeedback = (text: string | null): FeedbackFile => {
  if (text === null) {
    return EMPTY_FEEDBACK;
  }

  try {
    const parsed = FeedbackFileSchema.safeParse(JSON.parse(text));

    return parsed.success ? parsed.data : EMPTY_FEEDBACK;
  } catch {
    return EMPTY_FEEDBACK;
  }
};

/** The codes with `added` last, each once, at most MAX_SENT_CODES of them. */
const withCodes = (
  current: FeedbackFile,
  added: readonly string[],
  sentAt: string
): FeedbackFile["codes"] =>
  [
    ...current.codes.filter((entry) => !added.includes(entry.code)),
    ...added.map((code) => ({ code, sentAt })),
  ].slice(-MAX_SENT_CODES);

/** feedback.json beside the shelf: the codes this person's feedback carried, and notes an earlier version left waiting. */
export const openFeedbackStore = async (
  dataDir: string,
  fs: Pick<StoreFs, "readFile" | "writeAtomic">,
  now: () => Date = () => new Date()
): Promise<FeedbackStore> => {
  const file = path.join(dataDir, "feedback.json");

  const stored = await fs.readFile(file).catch((): null => null);
  let feedback = readFeedback(stored);

  // A note saved before feedback codes existed got its code as it was read,
  // and the words of notes already sent are dropped. Saving now keeps those
  // codes the same on every launch and leaves no sent feedback behind.
  if (
    stored !== null &&
    feedback !== EMPTY_FEEDBACK &&
    serialize(feedback) !== stored
  ) {
    await fs
      .writeAtomic(file, serialize(feedback))
      .catch((): void => undefined);
  }

  // Changes run one after another, and each one counts only once its file is
  // written: a failed write leaves the notes as they were.
  let queue: Promise<unknown> = Promise.resolve();

  const change = async (
    update: (current: FeedbackFile) => FeedbackFile
  ): Promise<void> => {
    const before = queue;

    const run = (async () => {
      await before;

      const changed = update(feedback);

      await fs.writeAtomic(file, serialize(changed));
      feedback = changed;
    })();

    queue = run.catch((): void => undefined);
    await run;
  };

  return {
    isYours: (code) => feedback.codes.some((entry) => entry.code === code),
    keepCode: async (code) => {
      const sentAt = now().toISOString();

      await change((current) => ({
        ...current,
        codes: withCodes(current, [code], sentAt),
      }));
    },
    markSent: async (batch) => {
      if (batch.notes.length === 0) {
        return;
      }

      const sentAt = now().toISOString();
      const taken = new Set(batch.notes.map((note) => note.id));
      const cut = batch.rest === "" ? null : batch.notes.at(-1)?.id;

      await change((current) => ({
        codes: withCodes(
          current,
          current.pending.flatMap((note) =>
            taken.has(note.id) ? [note.code] : []
          ),
          sentAt
        ),
        pending: current.pending.flatMap((note) => {
          if (note.id === cut) {
            return [{ ...note, text: batch.rest }];
          }

          return taken.has(note.id) ? [] : [note];
        }),
      }));
    },
    nextBatch: (fits) => feedbackBatch(feedback.pending, fits),
    pending: () => feedback.pending,
  };
};
