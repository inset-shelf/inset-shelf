import { splitNoteSteps } from "./note-steps";
import type { NoteStep } from "./note-steps";
import { DESCRIPTION_MAX, STEP_TEXT_MAX, STEPS_MAX } from "./shelf";
import type { ItemId, ShelfOp, Step } from "./shelf";
import { windowName } from "./window-title";

/** What Quick Capture's Description, Next Steps and Due fields hold when saved. */
export interface CaptureDetails {
  readonly description?: string | undefined;
  readonly steps?: readonly string[] | undefined;
  readonly due?: string | null | undefined;
  /** Plain `- ` bullets in the note stay note text; checkbox lines still become steps. */
  readonly keepBullets?: boolean | undefined;
}

/** The Next Steps field's filled lines, trimmed. */
const fieldSteps = (steps: readonly string[] | undefined): string[] =>
  (steps ?? [])
    .map((step) => step.trim().slice(0, STEP_TEXT_MAX))
    .filter((step) => step !== "");

/** How many steps a note can still add beside the Next Steps field's. */
export const noteStepRoom = (steps: readonly string[] | undefined): number =>
  Math.max(0, STEPS_MAX - fieldSteps(steps).length);

/**
 * A new note's words with its checklist lines taken out as Next Steps, ahead
 * of any in the Next Steps field. `needsWords`: the item has nothing else to
 * show (no pictures), so a note of checklist lines alone takes its first
 * step's words as its own, and keeps every step, checked ones checked.
 */
export const noteSteps = (
  note: string,
  { keepBullets, steps }: CaptureDetails,
  { needsWords }: { readonly needsWords: boolean }
): { readonly text: string; readonly steps: readonly NoteStep[] } => {
  const split = splitNoteSteps(note, {
    bullets: keepBullets !== true,
    room: noteStepRoom(steps),
  });

  const [first] = split.steps;

  return needsWords && split.text === "" && first !== undefined
    ? { steps: split.steps, text: first.text }
    : split;
};

/** A selection's typed note stays its description; an explicit Description follows after a blank line. */
export const mergeDescription = (note: string, explicit: string): string => {
  const first = note.trim();
  const second = explicit.trim();

  return (
    first === "" || second === "" ? first + second : `${first}\n\n${second}`
  ).slice(0, DESCRIPTION_MAX);
};

/**
 * Ops for the filled details of a new item; empty fields add nothing. `newId` makes each step's id.
 * `fromNote`: steps read from the note's checklist lines, which come first.
 */
export const detailOps = (
  id: ItemId,
  { description, due, steps }: CaptureDetails,
  newId: () => string,
  fromNote: readonly NoteStep[] = []
): readonly ShelfOp[] => {
  const ops: ShelfOp[] = [];
  const text = (description ?? "").trim();

  if (text !== "") {
    ops.push({
      description: text.slice(0, DESCRIPTION_MAX),
      id,
      type: "setDescription",
    });
  }

  const list: Step[] = [
    ...fromNote,
    ...fieldSteps(steps).map((step) => ({ done: false, text: step })),
  ]
    .slice(0, STEPS_MAX)
    .map((step) => ({ done: step.done, id: newId(), text: step.text }));

  if (list.length > 0) {
    ops.push({ id, steps: list, type: "setSteps" });
  }

  if (due !== undefined && due !== null) {
    ops.push({ due, id, type: "setDue" });
  }

  return ops;
};

/** True when any detail holds something worth keeping the window open for. */
export const hasDetails = ({
  description,
  due,
  steps,
}: CaptureDetails): boolean =>
  (description ?? "").trim() !== "" ||
  (steps ?? []).some((step) => step.trim() !== "") ||
  (due ?? null) !== null;

/** The parts of a source or window a note without words is named after. */
interface Named {
  readonly app: string | null;
  readonly title: string | null;
  readonly url?: string | null;
}

/**
 * The words a Quick Capture note is saved with: what was typed, or with
 * nothing typed, the linked windows' names, else the page or window it was
 * captured beside. Empty when there is nothing to name it after.
 */
export const captureText = (
  note: string,
  source: Named | null,
  windows: readonly Named[]
): string => {
  const typed = note.trim();

  if (typed !== "") {
    return typed;
  }

  if (windows.length > 0) {
    return windows.map(windowName).join(" · ");
  }

  if (source === null) {
    return "";
  }

  if (source.title !== null || source.app !== null) {
    return windowName(source);
  }

  return source.url ?? "";
};
