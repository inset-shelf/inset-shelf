import { randomUUID } from "node:crypto";
import path from "node:path";

import {
  EMPTY_FEEDBACK,
  feedbackBatch,
  FeedbackFileSchema,
} from "@shared/feedback";
import type { FeedbackFile, FeedbackNote } from "@shared/feedback";

import type { StoreFs } from "./shelf-store";

export interface FeedbackStore {
  /** Notes waiting for Send Feedback…, oldest first. */
  readonly pending: () => readonly FeedbackNote[];
  /** Keeps a "#feedback" note until it is sent. */
  readonly add: (text: string) => Promise<void>;
  /**
   * The notes that fit in one link, moved to sent: Send Feedback… opens the
   * form with them and the person presses Send there. Sent notes stay in the
   * file, so nothing written is lost.
   */
  readonly takeBatch: () => Promise<string>;
}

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

  let feedback = readFeedback(await fs.readFile(file).catch((): null => null));

  // Writes run one after another, so the file always ends with the last change.
  let queue: Promise<unknown> = Promise.resolve();

  const save = async (): Promise<void> => {
    const text = `${JSON.stringify(feedback, null, 2)}\n`;
    const before = queue;

    const write = (async () => {
      await before;
      await fs.writeAtomic(file, text);
    })();

    queue = write.catch((): void => undefined);
    await write;
  };

  return {
    add: async (text) => {
      feedback = {
        ...feedback,
        pending: [
          ...feedback.pending,
          { createdAt: now().toISOString(), id: randomUUID(), text },
        ],
      };
      await save();
    },
    pending: () => feedback.pending,
    takeBatch: async () => {
      const batch = feedbackBatch(feedback.pending);

      if (batch.ids.length === 0) {
        return "";
      }

      const sentAt = now().toISOString();

      feedback = {
        pending: feedback.pending.filter(
          (note) => !batch.ids.includes(note.id)
        ),
        sent: [
          ...feedback.sent,
          ...feedback.pending
            .filter((note) => batch.ids.includes(note.id))
            .map((note) => ({ ...note, sentAt })),
        ],
      };
      await save();

      return batch.text;
    },
  };
};
