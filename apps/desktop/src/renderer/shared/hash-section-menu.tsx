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
import { useState } from "react";
import type { KeyboardEvent } from "react";

import { PopoverContent } from "@/components/ui/popover";

import {
  findHashMention,
  hashSuggestions,
  feedbackIndex,
  optionAt,
  optionCount,
  stripHashMention,
} from "./hash-mention";
import type { HashSuggestions } from "./hash-mention";
import { moveHighlight } from "./section-filter";

const scrollOptionIntoView = (element: HTMLElement | null): void => {
  element?.scrollIntoView({ block: "nearest" });
};

const targetElement = (target: EventTarget | null): Element | null => {
  if (target instanceof Element) {
    return target;
  }

  return target instanceof Node ? target.parentElement : null;
};

/** What a screen reader calls a choice in the list. */
const optionName = (
  suggestions: HashSuggestions,
  option: ReturnType<typeof optionAt>
): string | null => {
  if (option === null) {
    return null;
  }

  if (option.kind === "section") {
    return option.section.name;
  }

  return option.kind === "feedback"
    ? `Add as feedback. ${FEEDBACK_HINT}`
    : `Create section ${suggestions.mention.query.trim()}`;
};

/**
 * What a screen reader hears as the list opens and the highlight moves: the editor keeps focus, so the
 * list's own buttons are never reached, and this says what ↩ would pick.
 */
const announce = (suggestions: HashSuggestions, highlight: number): string => {
  const count = optionCount(suggestions);
  const option = optionAt(suggestions, highlight);

  const name = optionName(suggestions, option);

  return name === null
    ? `${count === 1 ? "1 section" : `${count} sections`}. Up and down to choose, Return to pick, Escape to keep the # as text.`
    : `${name}, ${highlight + 1} of ${count}. Return to pick.`;
};

/** The sections offered while typing `#` in a note field, matching `SectionPicker`. */
export const HashSectionPopoverContent = ({
  activeSectionId,
  highlight,
  onDismiss,
  onHighlight,
  onPick,
  side = "bottom",
  suggestions,
}: {
  readonly activeSectionId: SectionId | null;
  /** Below the field in Quick Capture, above it at the foot of the shelf. */
  readonly side?: "top" | "bottom";
  readonly highlight: number;
  readonly onDismiss: () => void;
  readonly onHighlight: (index: number) => void;
  readonly onPick: (index: number) => void;
  readonly suggestions: HashSuggestions | null;
}) => (
  <PopoverContent
    align="start"
    className="w-60 gap-1.5 p-1.5"
    onCloseAutoFocus={(event) => {
      event.preventDefault();
    }}
    onFocusOutside={(event) => {
      event.preventDefault();
    }}
    onOpenAutoFocus={(event) => {
      event.preventDefault();
    }}
    onPointerDownOutside={(event) => {
      const element = targetElement(event.target);

      if (
        element !== null &&
        element.closest("[data-slot='input-group'], .ProseMirror") !== null
      ) {
        event.preventDefault();
      } else {
        onDismiss();
      }
    }}
    side={side}
    // The anchor is the caret, which moves without the list resizing, e.g. when the query wraps.
    updatePositionStrategy="always"
  >
    {suggestions === null ? null : (
      <output aria-live="polite" className="sr-only">
        {announce(suggestions, highlight)}
      </output>
    )}
    {suggestions === null ? null : (
      <fieldset className="-mx-1 flex max-h-40 flex-col overflow-y-auto px-1">
        <legend className="sr-only">Section suggestions</legend>
        {suggestions.rows.map(({ section }, position) => (
          <button
            aria-current={position === highlight ? "true" : undefined}
            className={cn(
              "flex w-full cursor-default items-center gap-2 rounded-md px-1.5 py-1 text-left text-sm",
              position === highlight && "bg-accent text-accent-foreground"
            )}
            key={section.id}
            onClick={() => {
              onPick(position);
            }}
            onMouseDown={(event) => {
              event.preventDefault();
            }}
            onMouseMove={() => {
              onHighlight(position);
            }}
            ref={position === highlight ? scrollOptionIntoView : undefined}
            tabIndex={-1}
            type="button"
          >
            <span className="flex size-4 shrink-0 items-center justify-center">
              {section.id === activeSectionId ? (
                <HugeiconsIcon icon={Tick02Icon} />
              ) : null}
            </span>
            <span className="min-w-0 flex-1 truncate">{section.name}</span>
          </button>
        ))}
        {suggestions.feedback ? (
          <button
            aria-current={
              highlight === feedbackIndex(suggestions) ? "true" : undefined
            }
            className={cn(
              "flex w-full cursor-default items-start gap-2 rounded-md px-1.5 py-1 text-left text-sm",
              highlight === feedbackIndex(suggestions) &&
                "bg-accent text-accent-foreground"
            )}
            onClick={() => {
              onPick(feedbackIndex(suggestions));
            }}
            onMouseDown={(event) => {
              event.preventDefault();
            }}
            onMouseMove={() => {
              onHighlight(feedbackIndex(suggestions));
            }}
            ref={
              highlight === feedbackIndex(suggestions)
                ? scrollOptionIntoView
                : undefined
            }
            tabIndex={-1}
            type="button"
          >
            <span className="flex h-5 w-4 shrink-0 items-center justify-center">
              <HugeiconsIcon icon={Bug01Icon} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate">Add as Feedback</span>
              <span className="text-muted-foreground text-xs text-pretty">
                {FEEDBACK_HINT}
              </span>
            </span>
          </button>
        ) : null}
        {suggestions.create ? (
          <button
            aria-current={
              highlight === optionCount(suggestions) - 1 ? "true" : undefined
            }
            className={cn(
              "flex w-full cursor-default items-center gap-2 rounded-md px-1.5 py-1 text-left text-sm",
              highlight === optionCount(suggestions) - 1 &&
                "bg-accent text-accent-foreground"
            )}
            onClick={() => {
              onPick(optionCount(suggestions) - 1);
            }}
            onMouseDown={(event) => {
              event.preventDefault();
            }}
            onMouseMove={() => {
              onHighlight(optionCount(suggestions) - 1);
            }}
            ref={
              highlight === optionCount(suggestions) - 1
                ? scrollOptionIntoView
                : undefined
            }
            tabIndex={-1}
            type="button"
          >
            <span className="flex size-4 shrink-0 items-center justify-center">
              <HugeiconsIcon icon={PlusSignIcon} />
            </span>
            <span className="min-w-0 flex-1 truncate">
              Create section ‘{suggestions.mention.query.trim()}’
            </span>
          </button>
        ) : null}
      </fieldset>
    )}
  </PopoverContent>
);

const isAcceptKey = (event: KeyboardEvent<HTMLDivElement>): boolean =>
  (event.key === "Enter" || event.key === "Tab") &&
  !event.shiftKey &&
  !event.metaKey &&
  !event.ctrlKey &&
  !event.altKey;

/** Manages inline `#` section autocomplete state, keyboard handling, and picking. */
export const useHashAutocomplete = ({
  enabled,
  onCreateSection,
  onPickFeedback,
  onPicked,
  onSelectSection,
  onTextChange,
  sections,
  text,
}: {
  readonly enabled: boolean;
  readonly text: string;
  readonly sections: readonly SectionSummary[];
  readonly onSelectSection: (id: SectionId) => void;
  readonly onCreateSection?: (name: string) => void;
  /** "#feedback": the note becomes feedback for the Inset team. Absent where that isn't offered. */
  readonly onPickFeedback?: () => void;
  readonly onTextChange: (next: string) => void;
  readonly onPicked: () => void;
}) => {
  const [highlight, setHighlight] = useState(0);
  // A lone "Create" row is only a suggestion until the user moves to it, so Enter and Tab keep their usual jobs.
  const [chosen, setChosen] = useState(false);
  const [dismissedStart, setDismissedStart] = useState<number | null>(null);

  const raw = enabled
    ? hashSuggestions(
        text,
        sections,
        onCreateSection !== undefined,
        onPickFeedback !== undefined
      )
    : null;

  const suggestions =
    raw !== null && raw.mention.start !== dismissedStart ? raw : null;

  const count = suggestions === null ? 0 : optionCount(suggestions);

  const currentHighlight = Math.min(highlight, Math.max(count - 1, 0));

  // Add as Feedback counts as a real choice: "#feedback" then Return picks it.
  const createOnly =
    suggestions !== null &&
    suggestions.rows.length === 0 &&
    !suggestions.feedback;

  const shownHighlight = createOnly && !chosen ? -1 : currentHighlight;

  const choose = (index: number): void => {
    setChosen(true);
    setHighlight(index);
  };

  const dismiss = (): void => {
    if (suggestions !== null) {
      setDismissedStart(suggestions.mention.start);
    }
  };

  const pick = (index: number): void => {
    if (suggestions === null) {
      return;
    }

    const option = optionAt(suggestions, index);

    if (option === null) {
      return;
    }

    if (option.kind === "section") {
      onSelectSection(option.section.id);
    } else if (option.kind === "feedback") {
      onPickFeedback?.();
    } else {
      onCreateSection?.(suggestions.mention.query.trim());
    }

    setHighlight(0);
    setChosen(false);
    setDismissedStart(null);
    onTextChange(stripHashMention(text, suggestions.mention));
    onPicked();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): boolean => {
    if (suggestions === null || event.nativeEvent.isComposing) {
      return false;
    }

    // Escape closes the list from any control in the composer, so focus on Add can't trap it.
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      dismiss();

      return true;
    }

    // Only the editor itself drives the list: Add, the section button and the like keep their own keys.
    const inEditor = targetElement(event.target)?.closest(".ProseMirror");

    if (inEditor === null || inEditor === undefined) {
      return false;
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      event.stopPropagation();
      choose(
        moveHighlight(
          currentHighlight,
          event.key === "ArrowDown" ? 1 : -1,
          count
        )
      );

      return true;
    }

    if (isAcceptKey(event)) {
      if (createOnly && !chosen) {
        return false;
      }

      event.preventDefault();
      event.stopPropagation();
      pick(shownHighlight);

      return true;
    }

    return false;
  };

  const onTextEdited = (next: string): void => {
    setHighlight(0);
    setChosen(false);

    if (
      dismissedStart !== null &&
      findHashMention(next)?.start !== dismissedStart
    ) {
      setDismissedStart(null);
    }
  };

  return {
    handleDismiss: dismiss,
    handleHighlight: choose,
    handleKeyDown,
    handlePick: pick,
    highlight: shownHighlight,
    onTextEdited,
    open: suggestions !== null,
    suggestions,
  };
};
