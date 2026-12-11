import {
  Calendar03Icon,
  Cancel01Icon,
  CheckListIcon,
  TextAlignLeftIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import type { DetailField } from "@shared/contracts";
import { dueChipText } from "@shared/due";
import { DESCRIPTION_MAX, STEP_TEXT_MAX, STEPS_MAX } from "@shared/shelf";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { IconTip } from "@/shared/detail-buttons";
import { DueMenu, dueLabel } from "@/shelf/item-meta";

/** The Due field once added; `value` is null until a day is picked. */
export interface CaptureDue {
  readonly value: string | null;
}

export interface CaptureStep {
  readonly id: string;
  readonly text: string;
}

/** Asks the details to focus (or open) one field; `n` makes a repeat of the same field count. */
export interface FocusRequest {
  readonly field: DetailField;
  readonly n: number;
}

export interface ComposerDetailsProps {
  /** null while the field is not added. */
  readonly description: string | null;
  readonly steps: readonly CaptureStep[] | null;
  readonly due: CaptureDue | null;
  readonly request: FocusRequest | null;
  readonly dueKeys: string | null;
  readonly onDescriptionChange: (text: string | null) => void;
  readonly onStepsChange: (steps: readonly CaptureStep[] | null) => void;
  readonly onDueChange: (due: CaptureDue | null) => void;
  readonly onFocusNote: () => void;
  /** The Due menu, held here so a Due request opens it as the field appears. */
  readonly dueMenuOpen: boolean;
  readonly onDueMenuOpenChange: (open: boolean) => void;
  readonly onCalendarOpenChange: (open: boolean) => void;
}

/**
 * One detail, compact, as Quick Capture and the screenshot card both show it: its icon, named on
 * hover since no label heads it, then the field, then ✕ to remove it.
 */
/**
 * What Description's box and each step's field share over the ui box look (border, radius, fill,
 * focus ring): their padding, type and line, so a one-line description is exactly as tall as a step.
 */
const DETAIL_FIELD = "px-2.5 py-1.25 text-sm leading-5";

/** A detail's ✕, or one step's: as tall as a one-line field, so it sits on the field's line as the icon does. */
const RemoveButton = ({
  label,
  onRemove,
}: {
  readonly label: string;
  readonly onRemove: () => void;
}) => (
  <IconTip label={label}>
    <Button
      aria-label={label}
      className="h-8 shrink-0"
      onClick={onRemove}
      size="icon-xs"
      type="button"
      variant="ghost"
    >
      <HugeiconsIcon icon={Cancel01Icon} />
    </Button>
  </IconTip>
);

const Row = ({
  children,
  icon,
  label,
  onRemove,
  title,
}: {
  readonly children: ReactNode;
  readonly icon: typeof CheckListIcon;
  /** "next steps", in "Remove next steps". */
  readonly label: string;
  /** None where each line has its own ✕, as Next Steps' steps do. */
  readonly onRemove?: () => void;
  /** Its name on the icon: "Next Steps". */
  readonly title: string;
}) => (
  <section aria-label={title} className="flex items-start gap-1.5">
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="text-muted-foreground flex h-8 shrink-0 items-center">
          <HugeiconsIcon aria-hidden="true" icon={icon} size={14} />
        </span>
      </TooltipTrigger>
      <TooltipContent>{title}</TooltipContent>
    </Tooltip>
    <div className="min-w-0 flex-1">{children}</div>
    {onRemove === undefined ? null : (
      <RemoveButton label={`Remove ${label}`} onRemove={onRemove} />
    )}
  </section>
);

/** Focus alone may only bring the caret into view; where the pane scrolls, the whole field shows. */
const focusInView = (element: HTMLElement | null | undefined): void => {
  element?.focus();
  element?.scrollIntoView({ block: "nearest" });
};

/** The Description, Next Steps and Due fields a capture can carry; only the ones added show. */
export const ComposerDetails = ({
  description,
  dueKeys,
  dueMenuOpen,
  due,
  onCalendarOpenChange,
  onDescriptionChange,
  onDueChange,
  onDueMenuOpenChange,
  onFocusNote,
  onStepsChange,
  request,
  steps,
}: ComposerDetailsProps) => {
  const [now, setNow] = useState(() => new Date());
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const stepRefs = useRef(new Map<string, HTMLInputElement>());
  const focusStep = useRef<string | null>(null);

  // Only a new request acts; the fields it names are as the render left them. Due's menu opens by its prop.
  const onRequest = useEffectEvent((next: FocusRequest) => {
    if (next.field === "description") {
      focusInView(descriptionRef.current);
    } else if (next.field === "steps") {
      // The step Next Steps added: the last.
      const last = steps?.at(-1);

      if (last !== undefined) {
        focusInView(stepRefs.current.get(last.id));
      }
    }
  });

  useEffect(() => {
    if (request !== null) {
      onRequest(request);
    }
  }, [request]);

  // After every render: a step added or removed by a key leaves its focus here.
  useEffect(() => {
    const id = focusStep.current;

    if (id !== null) {
      focusStep.current = null;
      focusInView(stepRefs.current.get(id));
    }
  });

  const toNote = (event: KeyboardEvent): boolean => {
    if (event.key === "Escape" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      onFocusNote();

      return true;
    }

    return false;
  };

  const changeStep = (id: string, text: string): void => {
    onStepsChange(
      (steps ?? []).map((step) => (step.id === id ? { ...step, text } : step))
    );
  };

  // A step left empty goes, as on the shelf; while a press is down it waits until the press's click is done, so what was pressed stays under the pointer.
  const pressing = useRef(false);
  const leaving = useRef<string | null>(null);

  const dropEmpty = (id: string): void => {
    const step = steps?.find((each) => each.id === id);

    if (steps === null || step === undefined || step.text.trim() !== "") {
      return;
    }

    const rest = steps.filter((each) => each.id !== id);

    onStepsChange(rest.length === 0 ? null : rest);
  };

  const released = useEffectEvent((id: string) => {
    dropEmpty(id);
  });

  useEffect(() => {
    const down = (): void => {
      pressing.current = true;
    };

    const up = (): void => {
      pressing.current = false;

      const id = leaving.current;

      leaving.current = null;

      // After the click the release makes: dropped now, the pressed button (a ✕, Next Steps) would be gone before its click lands.
      if (id !== null) {
        setTimeout(() => {
          released(id);
        }, 0);
      }
    };

    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up, true);

    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
    };
  }, []);

  const leaveStep = (id: string): void => {
    if (pressing.current) {
      leaving.current = id;
    } else {
      dropEmpty(id);
    }
  };

  // A step's ✕: the keyboard goes to the step that takes its place, else the one before, else the note once none is left.
  const removeStep = (index: number): void => {
    if (steps === null) {
      return;
    }

    const rest = steps.toSpliced(index, 1);
    const next = rest[index] ?? rest[index - 1];

    if (next === undefined) {
      onStepsChange(null);
      onFocusNote();

      return;
    }

    focusStep.current = next.id;
    onStepsChange(rest);
  };

  const stepKey = (event: KeyboardEvent<HTMLInputElement>, index: number) => {
    if (toNote(event) || event.nativeEvent.isComposing || steps === null) {
      return;
    }

    const step = steps[index];

    if (step === undefined) {
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();

      if (steps.length < STEPS_MAX) {
        const added = { id: crypto.randomUUID(), text: "" };

        focusStep.current = added.id;
        onStepsChange(steps.toSpliced(index + 1, 0, added));
      }
    } else if (event.key === "Backspace" && step.text === "") {
      event.preventDefault();

      const rest = steps.filter((other) => other.id !== step.id);
      const before = steps[index - 1];

      if (before === undefined) {
        onFocusNote();
      } else {
        focusStep.current = before.id;
      }

      onStepsChange(rest.length === 0 ? null : rest);
    }
  };

  return description === null && steps === null && due === null ? null : (
    // The padding keeps the fields' focus rings clear of the scroll clip.
    <div className="-m-0.5 flex max-h-60 flex-col gap-2 overflow-y-auto p-0.5">
      {description === null ? null : (
        <Row
          icon={TextAlignLeftIcon}
          label="description"
          title="Description"
          onRemove={() => {
            onDescriptionChange(null);
            onFocusNote();
          }}
        >
          <Textarea
            aria-label="Description"
            className={cn(DETAIL_FIELD, "max-h-32 min-h-8 resize-none")}
            maxLength={DESCRIPTION_MAX}
            onChange={(event) => {
              onDescriptionChange(event.target.value);
            }}
            onKeyDown={(event) => {
              toNote(event);
            }}
            placeholder="Description"
            ref={descriptionRef}
            value={description}
          />
        </Row>
      )}

      {steps === null ? null : (
        <Row icon={CheckListIcon} label="next steps" title="Next Steps">
          {/* Each step has its own ✕; the last one gone takes Next Steps with it. */}
          <ul className="flex flex-col gap-1">
            {steps.map((step, index) => (
              <li className="flex items-start gap-1.5" key={step.id}>
                <Input
                  aria-label={`Step ${String(index + 1)}`}
                  className={cn(DETAIL_FIELD, "h-8 flex-1")}
                  maxLength={STEP_TEXT_MAX}
                  onBlur={() => {
                    leaveStep(step.id);
                  }}
                  onChange={(event) => {
                    changeStep(step.id, event.target.value);
                  }}
                  onKeyDown={(event) => {
                    stepKey(event, index);
                  }}
                  placeholder="Next step"
                  ref={(element) => {
                    if (element === null) {
                      stepRefs.current.delete(step.id);
                    } else {
                      stepRefs.current.set(step.id, element);
                    }
                  }}
                  value={step.text}
                />
                <RemoveButton
                  label={`Remove step ${String(index + 1)}`}
                  onRemove={() => {
                    removeStep(index);
                  }}
                />
              </li>
            ))}
          </ul>
        </Row>
      )}

      {due === null ? null : (
        <Row
          icon={Calendar03Icon}
          label="due date"
          title="Due"
          onRemove={() => {
            onDueChange(null);
            onFocusNote();
          }}
        >
          {/* As details show Due: the button as wide as its words. */}
          <div className="flex min-h-8 items-center">
            <DueMenu
              due={due.value}
              keys={dueKeys}
              now={now}
              onCalendarOpenChange={onCalendarOpenChange}
              onOpenChange={(open) => {
                // Today moves on while the window stays open: the quick days count from when the menu opens.
                if (open) {
                  setNow(new Date());
                }

                onDueMenuOpenChange(open);
              }}
              onSet={(value) => {
                onDueChange({ value });
              }}
              open={dueMenuOpen}
            >
              <Button
                aria-label={
                  due.value === null
                    ? "Set due date"
                    : `${dueLabel(due.value, now)}. Change due date`
                }
                size="xs"
                type="button"
                variant="outline"
              >
                {due.value === null
                  ? "Set due date"
                  : dueChipText(due.value, now)}
              </Button>
            </DueMenu>
          </div>
        </Row>
      )}
    </div>
  );
};
