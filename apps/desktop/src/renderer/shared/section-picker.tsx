/* oxlint-disable jsx-a11y/prefer-tag-over-role -- an ARIA combobox over a custom listbox (section-choices.tsx). */
import { ArrowDown01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import type { SectionSummary } from "@shared/contracts";
import { SECTION_NAME_MAX } from "@shared/shelf";
import type { SectionId } from "@shared/shelf";
import { useId, useState } from "react";
import type { KeyboardEvent } from "react";

import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@/components/ui/popover";
import type { MarkdownFieldHandle } from "@/shelf/markdown-field";

import { SectionChoices } from "./section-choices";
import {
  canCreateSection,
  filterSections,
  moveHighlight,
} from "./section-filter";

interface PickerProps {
  readonly sections: readonly SectionSummary[];
  readonly activeSectionId: SectionId | null;
  readonly onSelectSection: (id: SectionId) => void;
  readonly onCreateSection?: (name: string) => void;
  readonly onDone: () => void;
}

const PickerBody = ({
  activeSectionId,
  onCreateSection,
  onDone,
  onSelectSection,
  sections,
}: PickerProps) => {
  const listId = useId();
  const [query, setQuery] = useState("");
  const rows = filterSections(sections, query);

  const create =
    onCreateSection !== undefined && canCreateSection(sections, query);

  const count = rows.length + (create ? 1 : 0);

  const [highlight, setHighlight] = useState(() =>
    Math.max(
      0,
      sections.findIndex((section) => section.id === activeSectionId)
    )
  );

  const current = Math.min(highlight, Math.max(count - 1, 0));

  const pick = (index: number): void => {
    const row = rows[index];

    if (row !== undefined) {
      onSelectSection(row.section.id);
      onDone();
    } else if (create && index === rows.length) {
      onCreateSection(query.trim());
      onDone();
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.nativeEvent.isComposing) {
      return;
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setHighlight(
        moveHighlight(current, event.key === "ArrowDown" ? 1 : -1, count)
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      pick(current);
    }
  };

  const optionId = (index: number): string => `${listId}-${index}`;

  return (
    <>
      <Input
        aria-activedescendant={count > 0 ? optionId(current) : undefined}
        aria-autocomplete="list"
        aria-controls={listId}
        aria-label="Find a section"
        autoComplete="off"
        className="h-7"
        maxLength={SECTION_NAME_MAX}
        onChange={(event) => {
          setQuery(event.target.value);
          setHighlight(0);
        }}
        onKeyDown={onKeyDown}
        placeholder="Find a section…"
        role="combobox"
        aria-expanded
        spellCheck={false}
        value={query}
      />
      <div
        className="-mx-1 flex max-h-40 flex-col overflow-y-auto px-1"
        id={listId}
        role="listbox"
      >
        <SectionChoices
          activeSectionId={activeSectionId}
          create={create ? query.trim() : null}
          highlight={current}
          mode={{ kind: "listbox", optionId }}
          onHighlight={setHighlight}
          onPick={pick}
          sections={rows.map((row) => row.section)}
        />
        {count === 0 ? (
          <p className="text-muted-foreground px-1.5 py-1 text-sm">
            No sections
          </p>
        ) : null}
      </div>
    </>
  );
};

/** Searchable section switcher; the input keeps focus while arrows move the highlight. */
export const SectionPicker = ({
  activeSectionName,
  field,
  onOpenChange,
  open,
  ...rest
}: Omit<PickerProps, "onDone"> & {
  readonly activeSectionName: string;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly field: { readonly current: MarkdownFieldHandle | null };
}) => (
  <Popover modal={false} onOpenChange={onOpenChange} open={open}>
    <PopoverAnchor asChild>
      <Button
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`Section for this note: ${activeSectionName}`}
        className="max-w-44"
        data-section-trigger=""
        onClick={() => {
          onOpenChange(!open);
        }}
        onKeyDown={(event) => {
          // ↓ opens the list as ↩ does, as on any list button.
          if (event.key === "ArrowDown" && !open) {
            event.preventDefault();
            onOpenChange(true);
          }
        }}
        size="xs"
        type="button"
        variant="secondary"
      >
        <span className="truncate">{activeSectionName}</span>
        <HugeiconsIcon
          className="text-muted-foreground shrink-0"
          icon={ArrowDown01Icon}
        />
      </Button>
    </PopoverAnchor>
    <PopoverContent
      align="start"
      className="w-60 gap-1.5 p-1.5"
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        field.current?.focus();
      }}
      onInteractOutside={(event) => {
        // The trigger's own click toggles; closing here too would reopen it.
        if (
          event.target instanceof Element &&
          event.target.closest("[data-section-trigger]") !== null
        ) {
          event.preventDefault();
        }
      }}
    >
      <PickerBody
        {...rest}
        onDone={() => {
          onOpenChange(false);
        }}
      />
    </PopoverContent>
  </Popover>
);
