import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

import { withoutAppName } from "@shared/window-title";
import { z } from "zod";

const ThreadSchema = z.object({
  id: z
    .string()
    .regex(/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/u),
  thread_name: z.string(),
  updated_at: z.string(),
});

type Thread = z.output<typeof ThreadSchema>;

/** The threads in the index, one JSON object per line; lines it can't read are skipped. */
export const parseThreadIndex = (text: string): readonly Thread[] =>
  text.split("\n").flatMap((line) => {
    try {
      const parsed = ThreadSchema.safeParse(JSON.parse(line));

      return parsed.success ? [parsed.data] : [];
    } catch {
      return [];
    }
  });

/** The threads with this exact title, each once: the index lists a thread again after each change to it. */
const idsNamed = (
  threads: readonly Thread[],
  title: string
): ReadonlySet<string> =>
  new Set(
    threads.flatMap((thread) =>
      thread.thread_name === title ? [thread.id] : []
    )
  );

/** The thread, when there is exactly one: of two, nothing says which the title means. */
const only = (ids: ReadonlySet<string>): string | null => {
  const [id] = ids;

  return ids.size === 1 && id !== undefined ? id : null;
};

/**
 * The thread a ChatGPT window shows: found by its title as read, or without
 * the app's name Windows adds to it, which items kept by an earlier build
 * also lack. Null when the title names two threads, never the newer of
 * them: the older may be the one in front. For a caption Windows shows now,
 * that is also when both spellings name a thread: `Plan - ChatGPT` is then
 * thread Plan, or the thread of that name. A Mac's caption and a saved title
 * are the title as read first.
 */
export const threadOfWindow = (
  threads: readonly Thread[],
  title: string,
  windowsCaption: boolean
): string | null => {
  const asRead = idsNamed(threads, title);
  const bare = withoutAppName(title, "ChatGPT");

  const shown = bare === title ? new Set<string>() : idsNamed(threads, bare);

  if (windowsCaption) {
    return only(new Set([...asRead, ...shown]));
  }

  return only(asRead.size > 0 ? asRead : shown);
};

/** The codex:// link of the thread `title` names in the index's `text`; null when it names none, or two. */
export const threadLinkIn = (
  text: string,
  title: string,
  windowsCaption: boolean
): string | null => {
  const id = threadOfWindow(parseThreadIndex(text), title, windowsCaption);

  return id === null ? null : `codex://threads/${id}`;
};

/**
 * The ChatGPT desktop app (built on Codex) names its window after the open
 * thread, and lists its threads with their titles in ~/.codex. A thread found
 * by its title opens again with a codex:// link; null when there is none,
 * or two share the title.
 */
export const chatGptThreadLink = async (
  title: string | null,
  windowsCaption: boolean
): Promise<string | null> => {
  if (title === null) {
    return null;
  }

  try {
    const text = await readFile(
      path.join(homedir(), ".codex", "session_index.jsonl"),
      "utf-8"
    );

    return threadLinkIn(text, title, windowsCaption);
  } catch {
    return null;
  }
};
