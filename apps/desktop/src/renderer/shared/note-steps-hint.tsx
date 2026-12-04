import { CheckListIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { countNoteSteps } from "@shared/note-steps";
import { useMemo } from "react";

const lines = (n: number): string => (n === 1 ? "1 line" : `${n} lines`);

/** What the hint says, or null when the note holds no line that could become a step. */
export const noteStepsHint = (
  note: string,
  keepBullets: boolean,
  room?: number
): { readonly text: string; readonly toggle: string | null } | null => {
  const { boxes, bullets } = countNoteSteps(note, room);

  if (boxes === 0 && bullets === 0) {
    return null;
  }

  if (bullets === 0) {
    return { text: `${lines(boxes)} will be Next Steps.`, toggle: null };
  }

  if (keepBullets) {
    return {
      text:
        boxes === 0
          ? "Bullets stay in the note."
          : `${lines(boxes)} with a box will be Next Steps. Bullets stay in the note.`,
      toggle: "Make bullets Next Steps",
    };
  }

  return {
    text: `${lines(boxes + bullets)} will be Next Steps.`,
    toggle: "Keep bullets in the note",
  };
};

/**
 * Under a new note: how many of its checklist lines (`- [ ]`, `- [x]`, and
 * plain `- ` bullets) will be saved as Next Steps, and the switch that keeps
 * plain bullets as note text instead.
 */
export const NoteStepsHint = ({
  keepBullets,
  note,
  onKeepBulletsChange,
  room,
}: {
  readonly note: string;
  /** How many steps the item has room for beside those in the Next Steps field. */
  readonly room: number;
  readonly keepBullets: boolean;
  readonly onKeepBulletsChange: (keep: boolean) => void;
}) => {
  const hint = useMemo(
    () => noteStepsHint(note, keepBullets, room),
    [note, keepBullets, room]
  );

  if (hint === null) {
    return null;
  }

  return (
    <p
      aria-live="polite"
      className="text-muted-foreground flex min-h-6 items-center gap-1.5 px-1 text-xs"
    >
      <HugeiconsIcon className="size-3.5 shrink-0" icon={CheckListIcon} />
      <span className="min-w-0">{hint.text}</span>
      {hint.toggle === null ? null : (
        <Button
          onClick={() => {
            onKeepBulletsChange(!keepBullets);
          }}
          onMouseDown={(event) => {
            // The note keeps focus, so typing goes on where it was.
            event.preventDefault();
          }}
          size="xs"
          type="button"
          variant="link"
        >
          {hint.toggle}
        </Button>
      )}
    </p>
  );
};
