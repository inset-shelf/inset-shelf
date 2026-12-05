import { STEP_TEXT_MAX, STEPS_MAX } from "./shelf";

/** A Next Step read from a checklist line of a new note. */
export interface NoteStep {
  readonly text: string;
  readonly done: boolean;
}

/** What a new note's words become: the note left once its checklist lines are taken out, and those lines as steps. */
export interface SplitNote {
  readonly text: string;
  readonly steps: readonly NoteStep[];
}

export interface SplitOptions {
  /** Plain `- ` bullets become steps too; off, only `- [ ]` and `- [x]` lines do. */
  readonly bullets: boolean;
  /** How many steps the item still has room for. */
  readonly room?: number;
}

// "- [ ] text", "- [x] text", or "- text"; the note field writes a box as "- \[ ]" so it isn't read as one.
const BULLET = /^- (?<rest>.*)$/u;
const BOX = /^\\?\[(?<mark>[ Xx])\](?:\s+|$)/u;
const FENCE = /^ {0,3}(?<marks>`{3,}|~{3,})/u;
const ESCAPED = /\\(?<char>[!-/:-@[-`{-~])/gu;

// A code span, whose backslashes are its own and stay.
const CODE_SPAN = /(?<span>(?<ticks>`+)[^`]*?\k<ticks>)/u;

/** Markdown's escapes taken off outside code spans. */
const unescape = (text: string): string =>
  text
    .split(CODE_SPAN)
    .map((part, index) =>
      // split puts each span and its ticks between the parts around it.
      index % 3 === 0 ? part.replaceAll(ESCAPED, "$<char>") : part
    )
    .filter((_part, index) => index % 3 !== 2)
    .join("");

/** One line read as a step, or null when it stays in the note. */
const stepOf = (line: string, bullets: boolean): NoteStep | null => {
  const rest = BULLET.exec(line)?.groups?.rest;

  if (rest === undefined) {
    return null;
  }

  const box = BOX.exec(rest);

  if (box === null && !bullets) {
    return null;
  }

  // The step shows as plain text, so Markdown's escapes come off.
  const text = unescape(box === null ? rest : rest.slice(box[0].length)).trim();

  // A long line would be cut short as a step, so it stays whole in the note.
  if (text === "" || text.length > STEP_TEXT_MAX) {
    return null;
  }

  return { done: box?.groups?.mark?.toLowerCase() === "x", text };
};

/** Whether `line` closes a fence opened with `marks`. */
const closes = (line: string, marks: string): boolean => {
  const found = FENCE.exec(line)?.groups?.marks;

  return (
    found !== undefined &&
    found.startsWith(marks.slice(0, 1)) &&
    found.length >= marks.length &&
    line.trim() === found
  );
};

/** The note's lines joined, with one blank line at most where steps came out; blank lines elsewhere stay. */
const closeGaps = (lines: readonly (string | null)[]): string => {
  const out: string[] = [];
  let gap = false;

  for (const line of lines) {
    if (line === null) {
      gap = true;
    } else if (
      // A blank line that would join one before the steps, or start the note, goes.
      !gap ||
      line.trim() !== "" ||
      (out.at(-1) ?? "").trim() !== ""
    ) {
      gap = false;
      out.push(line);
    }
  }

  return out.join("\n").trim();
};

/**
 * Takes a new note's checklist lines out as Next Steps: `- [ ]` makes an
 * open step and `- [x]` a checked one; with `bullets`, a plain `- ` line
 * makes an open step too. A line stays in the note when it is indented, is
 * inside a fenced code block, has nested lines under it, or would not fit a
 * step. The note keeps the rest, with blank lines where steps were closed up.
 */
export const splitNoteSteps = (
  note: string,
  { bullets, room = STEPS_MAX }: SplitOptions
): SplitNote => {
  const lines = note.split(/\r?\n/u);
  // null where a step was taken out.
  const kept: (string | null)[] = [];
  const steps: NoteStep[] = [];
  let fence: string | null = null;

  for (const [index, line] of lines.entries()) {
    if (fence !== null) {
      kept.push(line);

      if (closes(line, fence)) {
        fence = null;
      }

      continue;
    }

    const opens = FENCE.exec(line)?.groups?.marks;

    if (opens !== undefined) {
      fence = opens;
      kept.push(line);

      continue;
    }

    const next = lines[index + 1] ?? "";
    // Nested items or a continued line belong with this one, so the whole entry stays in the note.
    const nested = /^\s+\S/u.test(next);
    const step = nested || steps.length >= room ? null : stepOf(line, bullets);

    if (step === null) {
      kept.push(line);
    } else {
      steps.push(step);
      kept.push(null);
    }
  }

  return { steps, text: closeGaps(kept) };
};

/** Lines that would become steps: those with a box, and plain bullets. */
export interface NoteStepCount {
  readonly boxes: number;
  readonly bullets: number;
}

/** How many lines of `note` would become steps. */
export const countNoteSteps = (
  note: string,
  room: number = STEPS_MAX
): NoteStepCount => {
  const all = splitNoteSteps(note, { bullets: true, room }).steps.length;
  const boxes = splitNoteSteps(note, { bullets: false, room }).steps.length;

  return { boxes, bullets: all - boxes };
};
