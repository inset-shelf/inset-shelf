import { hasDetails } from "@shared/capture-details";
import type { CaptureDetails } from "@shared/capture-details";
import type { DetailField } from "@shared/contracts";
import { STEPS_MAX } from "@shared/shelf";
import { useMemo, useState } from "react";

import type {
  CaptureDue,
  CaptureStep,
  ComposerDetailsProps,
  FocusRequest,
} from "./composer-details";

/** The fields a note starts with; null for each it does not hold. */
export interface SeededDetails {
  readonly description: string | null;
  readonly steps: readonly CaptureStep[] | null;
  readonly due: CaptureDue | null;
}

/** The fields a stashed draft's details come back as. */
export const seedFrom = (
  details: CaptureDetails | null | undefined
): SeededDetails => {
  const { description, due, steps } = details ?? {};

  return {
    description: description ?? null,
    due: due === undefined || due === null ? null : { value: due },
    steps:
      steps === undefined || steps.length === 0
        ? null
        : steps.map((text) => ({ id: crypto.randomUUID(), text })),
  };
};

/** Next Steps' button: the first step, or one more after the last, as the shelf adds them; an empty last step is the one to write in. */
const withNewStep = (
  current: readonly CaptureStep[] | null
): readonly CaptureStep[] => {
  const last = current?.at(-1);

  if (current === null || current.length === 0) {
    return [{ id: crypto.randomUUID(), text: "" }];
  }

  return last?.text.trim() === "" || current.length >= STEPS_MAX
    ? current
    : [...current, { id: crypto.randomUUID(), text: "" }];
};

/**
 * Description, Next Steps and Due for a note not saved yet, as Quick Capture
 * and the shelf's note field both hold them: added from the "+" or its keys,
 * shown under the note by `ComposerDetails`, and saved with it.
 */
export const useComposerDetails = (
  initial: CaptureDetails | null | undefined = null
) => {
  // Read once, on the first render: a draft put aside comes back in its fields.
  const [description, setDescription] = useState(
    () => seedFrom(initial).description
  );

  const [steps, setSteps] = useState(() => seedFrom(initial).steps);
  const [due, setDue] = useState(() => seedFrom(initial).due);

  // Plain bullets in the note become Next Steps unless the user keeps them as note text.
  const [keepBullets, setKeepBullets] = useState(
    () => initial?.keepBullets === true
  );

  const [request, setRequest] = useState<FocusRequest | null>(null);
  const [dueMenuOpen, setDueMenuOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);

  // The same object while the fields stay as they are, so a page can tell main only when they change.
  const details: CaptureDetails = useMemo(
    () => ({
      description: description ?? undefined,
      due: due?.value,
      keepBullets: keepBullets ? true : undefined,
      steps: steps?.map((step) => step.text),
    }),
    [description, due, keepBullets, steps]
  );

  const clear = (): void => {
    setDescription(null);
    setSteps(null);
    setDue(null);
    setKeepBullets(false);
  };

  // Adds the field, or goes to it when it is there (Next Steps adds a step), the details acting on the request once rendered.
  const addField = (field: DetailField): void => {
    if (field === "description") {
      setDescription((current) => current ?? "");
    } else if (field === "steps") {
      setSteps((current) => withNewStep(current));
    } else {
      setDue((current) => current ?? { value: null });
      setDueMenuOpen(true);
    }

    setRequest((current) => ({ field, n: (current?.n ?? 0) + 1 }));
  };

  /** What `ComposerDetails` needs, but for the keys and the way back to the note. */
  const fieldProps: Omit<ComposerDetailsProps, "dueKeys" | "onFocusNote"> = {
    description,
    due,
    dueMenuOpen,
    onCalendarOpenChange: setCalendarOpen,
    onDescriptionChange: setDescription,
    onDueChange: setDue,
    onDueMenuOpenChange: setDueMenuOpen,
    onStepsChange: setSteps,
    request,
    steps,
  };

  return {
    addField,
    /** The menus the fields hold: the Due menu and its calendar. */
    calendarOpen,
    clear,
    details,
    dueMenuOpen,
    fieldProps,
    filled: hasDetails(details),
    /** Whether the note's plain `- ` bullets stay note text rather than becoming Next Steps. */
    keepBullets,
    handleKeepBulletsChange: setKeepBullets,
    /** Whether any field shows, even empty. */
    shown: description !== null || steps !== null || due !== null,
  };
};
