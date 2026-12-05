import { randomUUID } from "node:crypto";
import path from "node:path";

import {
  EMPTY_FEEDBACK,
  feedbackBatch,
  FeedbackFileSchema,
  newFeedbackCode,
} from "@shared/feedback";
import type {
  FeedbackBatch,
  FeedbackFile,
  FeedbackNote,
} from "@shared/feedback";

import type { StoreFs } from "./shelf-store";

export interface FeedbackStore {
  /** Notes waiting for Send Feedback…, oldest first. */
  readonly pending: () => readonly FeedbackNote[];
  /** Keeps a "#feedback" note until it is sent; rejects when the file can't be written. */
  readonly add: (text: string) => Promise<void>;
  /** The waiting notes that fit in one link; nothing changes until markSent. */
  readonly nextBatch: (
    fits: (text: string, codes: readonly string[]) => boolean
  ) => FeedbackBatch;
  /**
   * Moves a batch to sent once the form has opened with it. Sent notes stay in
   * the file, so nothing written is lost; what didn't fit of a cut note keeps
   * waiting.
   */
  readonly markSent: (batch: FeedbackBatch) => Promise<void>;
  /** What this person sent with a feedback code; undefined when the code isn't theirs. */
  readonly sentWith: (code: string) => string | undefined;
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

/** Feedback for the Inset team, kept in feedback.json beside the shelf and never in it. */
export const openFeedbackStore = async (
  dataDir: string,
  fs: Pick<StoreFs, "readFile" | "writeAtomic">,
  now: () => Date = () => new Date()
): Promise<FeedbackStore> => {
  const file = path.join(dataDir, "feedback.json");

  const stored = await fs.readFile(file).catch((): null => null);
  let feedback = readFeedback(stored);

  // A note saved before feedback codes existed got its code as it was read.
  // Saving it now keeps that code the same on every launch.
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
    add: async (text) => {
      const note = {
        code: newFeedbackCode(),
        createdAt: now().toISOString(),
        id: randomUUID(),
        text,
      };

      await change((current) => ({
        ...current,
        pending: [...current.pending, note],
      }));
    },
    markSent: async (batch) => {
      if (batch.ids.length === 0) {
        return;
      }

      const sentAt = now().toISOString();
      const cut = batch.rest === "" ? null : batch.ids.at(-1);

      await change((current) => {
        const taken = current.pending.filter((note) =>
          batch.ids.includes(note.id)
        );

        return {
          pending: current.pending.flatMap((note) => {
            if (note.id === cut) {
              return [{ ...note, text: batch.rest }];
            }

            return batch.ids.includes(note.id) ? [] : [note];
          }),
          sent: [
            ...current.sent,
            ...taken.map((note) => ({
              ...note,
              sentAt,
              text: note.id === cut ? batch.text : note.text,
            })),
          ],
        };
      });
    },
    nextBatch: (fits) => feedbackBatch(feedback.pending, fits),
    pending: () => feedback.pending,
    sentWith: (code) => feedback.sent.find((note) => note.code === code)?.text,
  };
};
