/* oxlint-disable jsx-a11y/prefer-tag-over-role, jsx-a11y/click-events-have-key-events -- in a listbox the input that keeps focus handles every key, so the options need none. */
import {
  Bug01Icon,
  PlusSignIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "@inset/ui/lib/utils";
import type { SectionSummary } from "@shared/contracts";
import { FEEDBACK_HINT } from "@shared/feedback";
import type { SectionId } from "@shared/shelf";
import type { ReactNode } from "react";

const scrollIntoView = (element: HTMLElement | null): void => {
  element?.scrollIntoView({ block: "nearest" });
};

/**
 * How the choices take the keyboard. `listbox`: options of a combobox whose
 * input keeps focus (the section button's list). `caret`: buttons beside a
 * note field that keeps focus and the caret (the `#` list), so a click
 * never takes focus from it.
 */
export type SectionChoicesMode =
  | { readonly kind: "listbox"; readonly optionId: (index: number) => string }
  | { readonly kind: "caret" };

const Choice = ({
  children,
  icon,
  index,
  highlighted,
  mode,
  onHighlight,
  onPick,
  top = false,
}: {
  readonly icon: ReactNode;
  readonly index: number;
  readonly highlighted: boolean;
  readonly mode: SectionChoicesMode;
  readonly onHighlight: (index: number) => void;
  readonly onPick: (index: number) => void;
  /** The icon sits by the first line, for a choice with a second line. */
  readonly top?: boolean;
  readonly children: ReactNode;
}) => {
  const shared = {
    className: cn(
      "flex w-full cursor-default gap-2 rounded-md px-1.5 py-1 text-left text-sm",
      top ? "items-start" : "items-center",
      highlighted && "bg-accent text-accent-foreground"
    ),
    onClick: () => {
      onPick(index);
    },
    onMouseMove: () => {
      onHighlight(index);
    },
    ref: highlighted ? scrollIntoView : undefined,
    tabIndex: -1,
  };

  const content = (
    <>
      <span
        className={cn(
          "flex w-4 shrink-0 items-center justify-center",
          top ? "h-5" : "size-4"
        )}
      >
        {icon}
      </span>
      {children}
    </>
  );

  return mode.kind === "listbox" ? (
    <div
      {...shared}
      aria-selected={highlighted}
      id={mode.optionId(index)}
      role="option"
    >
      {content}
    </div>
  ) : (
    <button
      {...shared}
      aria-current={highlighted ? "true" : undefined}
      // The note field keeps focus and its caret.
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      type="button"
    >
      {content}
    </button>
  );
};

/**
 * The sections to pick from, in the order every composer shows them: the
 * sections (the note's own ticked), Add as Feedback where `#feedback` is
 * offered, then Create section. One list for the section button and for
 * `#`, so both read, highlight and pick the same way.
 */
export const SectionChoices = ({
  activeSectionId,
  create,
  feedback = false,
  highlight,
  mode,
  onHighlight,
  onPick,
  sections,
}: {
  readonly sections: readonly SectionSummary[];
  readonly activeSectionId: SectionId | null;
  /** The name Create section would make; null when it isn't offered. */
  readonly create: string | null;
  readonly feedback?: boolean;
  /** The highlighted choice's place in the list; -1 for none. */
  readonly highlight: number;
  readonly mode: SectionChoicesMode;
  readonly onHighlight: (index: number) => void;
  readonly onPick: (index: number) => void;
}) => {
  const feedbackAt = sections.length;
  const createAt = sections.length + (feedback ? 1 : 0);
  const props = { mode, onHighlight, onPick };

  return (
    <>
      {sections.map((section, index) => (
        <Choice
          {...props}
          highlighted={index === highlight}
          icon={
            section.id === activeSectionId ? (
              <HugeiconsIcon icon={Tick02Icon} />
            ) : null
          }
          index={index}
          key={section.id}
        >
          <span className="min-w-0 flex-1 truncate">{section.name}</span>
        </Choice>
      ))}
      {feedback ? (
        <Choice
          {...props}
          highlighted={feedbackAt === highlight}
          icon={<HugeiconsIcon icon={Bug01Icon} />}
          index={feedbackAt}
          top
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate">Add as Feedback</span>
            <span className="text-muted-foreground text-xs text-pretty">
              {FEEDBACK_HINT}
            </span>
          </span>
        </Choice>
      ) : null}
      {create === null ? null : (
        <Choice
          {...props}
          highlighted={createAt === highlight}
          icon={<HugeiconsIcon icon={PlusSignIcon} />}
          index={createAt}
        >
          <span className="min-w-0 flex-1 truncate">
            Create section ‘{create}’
          </span>
        </Choice>
      )}
    </>
  );
};
