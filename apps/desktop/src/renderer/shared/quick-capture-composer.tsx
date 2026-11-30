import {
  AppWindowIcon,
  ArrowDown01Icon,
  Attachment01Icon,
  Edit02Icon,
  PlusSignIcon,
  SidebarRightIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import type { AddMenuShortcuts, SectionSummary } from "@shared/contracts";
import { DEFAULT_SECTION_NAME, parseComposer, TEXT_MAX } from "@shared/shelf";
import type { SectionId } from "@shared/shelf";
import { keyText } from "@shared/shortcut";
import { useEffect, useImperativeHandle, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode, Ref } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
} from "@/components/ui/input-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { isMac } from "@/shared/platform";
import { MarkdownField } from "@/shelf/markdown-field";
import type { MarkdownFieldHandle } from "@/shelf/markdown-field";
import type { AddActions } from "@/shelf/menus";

export interface QuickCaptureComposerProps {
  readonly sections: readonly SectionSummary[];
  readonly activeSectionId: SectionId;
  readonly onSelectSection: (id: SectionId) => void;
  readonly shortcuts: AddMenuShortcuts;
  readonly text: string;
  readonly onTextChange: (text: string) => void;
  readonly onSubmit: (markdown: string) => void;
  readonly onEscape: () => void;
  readonly placeholder: string;
  readonly ariaLabel: string;
  readonly canSubmitEmpty?: boolean;
  readonly allowSectionCommand?: boolean;
  readonly submitting?: boolean;
  readonly addActions: AddActions;
  readonly onOpenShelf: () => void;
  readonly onMenuOpenChange?: (open: boolean) => void;
  readonly onFocusChange?: (focused: boolean) => void;
  readonly autoFocus?: boolean;
  readonly fieldRef?: Ref<MarkdownFieldHandle>;
  readonly className?: string;
  readonly editorClassName?: string;
  readonly footerHint?: string;
  readonly headerExtra?: ReactNode;
  readonly submitLabel?: string;
}

const restoreFieldFocus = (
  field: { readonly current: MarkdownFieldHandle | null },
  event: Event
): void => {
  event.preventDefault();
  field.current?.focus();
};

const SectionMenu = ({
  activeSectionId,
  activeSectionName,
  field,
  onOpenChange,
  onSelectSection,
  open,
  sections,
}: {
  readonly sections: readonly SectionSummary[];
  readonly activeSectionId: SectionId;
  readonly activeSectionName: string;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSelectSection: (id: SectionId) => void;
  readonly field: { readonly current: MarkdownFieldHandle | null };
}) => (
  <DropdownMenu modal={false} onOpenChange={onOpenChange} open={open}>
    <DropdownMenuTrigger asChild>
      <Button
        aria-label={`Section: ${activeSectionName}`}
        className="max-w-44"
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
    </DropdownMenuTrigger>
    <DropdownMenuContent
      align="start"
      onCloseAutoFocus={(event) => {
        restoreFieldFocus(field, event);
      }}
    >
      <DropdownMenuLabel>Section</DropdownMenuLabel>
      <DropdownMenuSeparator />
      {sections.map((section, index) => (
        <DropdownMenuItem
          data-accelerator={
            index < 9 ? `CommandOrControl+${index + 1}` : undefined
          }
          key={section.id}
          onSelect={() => {
            onSelectSection(section.id);
          }}
        >
          <span className="flex size-4 shrink-0 items-center justify-center">
            {section.id === activeSectionId ? (
              <HugeiconsIcon icon={Tick02Icon} />
            ) : null}
          </span>
          <span className="min-w-0 flex-1 truncate">{section.name}</span>
          {index < 9 ? (
            <DropdownMenuShortcut>
              {keyText(`CommandOrControl+${index + 1}`, isMac)}
            </DropdownMenuShortcut>
          ) : null}
        </DropdownMenuItem>
      ))}
    </DropdownMenuContent>
  </DropdownMenu>
);

const ComposerAddMenu = ({
  actions,
  field,
  onOpenChange,
  open,
  shortcuts,
}: {
  readonly actions: AddActions;
  readonly shortcuts: AddMenuShortcuts;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly field: { readonly current: MarkdownFieldHandle | null };
}) => (
  <DropdownMenu modal={false} onOpenChange={onOpenChange} open={open}>
    <DropdownMenuTrigger asChild>
      <InputGroupButton aria-label="Add" size="icon-xs">
        <HugeiconsIcon icon={PlusSignIcon} />
      </InputGroupButton>
    </DropdownMenuTrigger>
    <DropdownMenuContent
      align="start"
      onCloseAutoFocus={(event) => {
        restoreFieldFocus(field, event);
      }}
    >
      <DropdownMenuItem
        onSelect={() => {
          actions.attachFiles();
        }}
      >
        <HugeiconsIcon icon={Attachment01Icon} />
        Attach Files
      </DropdownMenuItem>
      <DropdownMenuItem
        onSelect={() => {
          actions.newDrawing();
        }}
        shortcut={shortcuts.newDrawing ?? undefined}
      >
        <HugeiconsIcon icon={Edit02Icon} />
        New Drawing
      </DropdownMenuItem>
      <DropdownMenuItem
        onSelect={() => {
          actions.newWindowLink();
        }}
        shortcut={shortcuts.newWindowLink ?? undefined}
      >
        <HugeiconsIcon icon={AppWindowIcon} />
        New Window Link…
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);

const SectionCommandChip = ({
  existing,
  name,
}: {
  readonly existing: boolean;
  readonly name: string;
}) => (
  <span className="bg-pin/14 text-pin-ink dark:bg-pin/22 inline-flex h-5 max-w-56 min-w-0 items-center gap-1 rounded-md px-1.5 text-xs font-medium">
    <span className="shrink-0">↩</span>
    <span className="truncate">
      {existing ? "Go to section" : "New section"} ‘{name}’
    </span>
  </span>
);

const sectionIndexForKey = (event: KeyboardEvent<HTMLDivElement>): number => {
  if (
    event.repeat ||
    event.nativeEvent.isComposing ||
    event.altKey ||
    event.shiftKey
  ) {
    return -1;
  }

  const command = isMac
    ? event.metaKey && !event.ctrlKey
    : event.ctrlKey && !event.metaKey;

  if (!command || !/^[1-9]$/u.test(event.key)) {
    return -1;
  }

  return Number(event.key) - 1;
};

/**
 * Shared floating-window composer with a section switcher, "+" attach menu,
 * Markdown field and footer submit action.
 */
export const QuickCaptureComposer = ({
  activeSectionId,
  addActions,
  allowSectionCommand = true,
  ariaLabel,
  autoFocus = false,
  canSubmitEmpty = false,
  className,
  editorClassName,
  fieldRef,
  footerHint = "↩ Save · ⇧↩ New line",
  headerExtra,
  onEscape,
  onFocusChange,
  onMenuOpenChange,
  onOpenShelf,
  onSelectSection,
  onSubmit,
  onTextChange,
  placeholder,
  sections,
  shortcuts,
  submitLabel = "Save",
  submitting = false,
  text,
}: QuickCaptureComposerProps) => {
  const field = useRef<MarkdownFieldHandle>(null);
  const [sectionMenuOpen, setSectionMenuOpen] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const menuOpenRef = useRef(false);
  const latestMenuCallback = useRef(onMenuOpenChange);

  useEffect(() => {
    latestMenuCallback.current = onMenuOpenChange;
  });

  useEffect(
    () => () => {
      if (menuOpenRef.current) {
        latestMenuCallback.current?.(false);
      }
    },
    []
  );

  useImperativeHandle(
    fieldRef,
    () => ({
      element: () => field.current?.element() ?? null,
      focus: () => {
        field.current?.focus();
      },
    }),
    []
  );

  const notifyMenuState = (nextSection: boolean, nextAdd: boolean): void => {
    const nextOpen = nextSection || nextAdd;

    if (nextOpen !== menuOpenRef.current) {
      menuOpenRef.current = nextOpen;
      onMenuOpenChange?.(nextOpen);
    }
  };

  const activeSection =
    sections.find((section) => section.id === activeSectionId) ?? sections[0];

  const activeSectionName = activeSection?.name ?? DEFAULT_SECTION_NAME;

  const entry = allowSectionCommand ? parseComposer(text) : null;
  const isSectionCommand = entry?.kind === "section";

  const existingSection =
    entry?.kind === "section" &&
    sections.some(
      (section) => section.name.toLowerCase() === entry.name.toLowerCase()
    );

  const canSubmit = !submitting && (canSubmitEmpty || text.trim() !== "");

  const handleKeyDownCapture = (event: KeyboardEvent<HTMLDivElement>): void => {
    const index = sectionIndexForKey(event);

    if (index < 0) {
      return;
    }

    const target = sections[index];

    if (target === undefined) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    onSelectSection(target.id);
  };

  return (
    <div
      className={cn("flex flex-col gap-2", className)}
      onBlurCapture={(event) => {
        const next = event.relatedTarget;

        if (!(next instanceof Node) || !event.currentTarget.contains(next)) {
          onFocusChange?.(false);
        }
      }}
      onFocusCapture={() => {
        onFocusChange?.(true);
      }}
      onKeyDownCapture={handleKeyDownCapture}
    >
      <div className="flex shrink-0 items-center justify-between gap-2">
        <SectionMenu
          activeSectionId={activeSectionId}
          activeSectionName={activeSectionName}
          field={field}
          onOpenChange={(open) => {
            setSectionMenuOpen(open);
            notifyMenuState(open, addMenuOpen);
          }}
          onSelectSection={onSelectSection}
          open={sectionMenuOpen}
          sections={sections}
        />

        <div className="flex shrink-0 items-center gap-1">
          {headerExtra}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                aria-label="Open Inset Shelf"
                onClick={onOpenShelf}
                size="icon-xs"
                type="button"
                variant="ghost"
              >
                <HugeiconsIcon icon={SidebarRightIcon} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Open Inset Shelf</TooltipContent>
          </Tooltip>
        </div>
      </div>

      <InputGroup
        className="h-auto min-h-0 flex-1 items-start"
        onClick={(event) => {
          if (
            !(
              event.target instanceof HTMLElement &&
              event.target.closest(
                "button, [role='menu'], [data-slot='input-group-addon'], .ProseMirror"
              ) !== null
            )
          ) {
            field.current?.focus();
          }
        }}
      >
        <InputGroupAddon align="inline-start-top">
          <ComposerAddMenu
            actions={addActions}
            field={field}
            onOpenChange={(open) => {
              setAddMenuOpen(open);
              notifyMenuState(sectionMenuOpen, open);
            }}
            open={addMenuOpen}
            shortcuts={shortcuts}
          />
        </InputGroupAddon>

        <MarkdownField
          ariaLabel={ariaLabel}
          autoFocus={autoFocus}
          className={cn("py-1.25 pr-2.5 pl-1.5", editorClassName)}
          controlSlot
          headingRules={false}
          keys={{
            onEscape: (markdown) => {
              if (markdown.trim() === "") {
                onEscape();
              } else {
                onTextChange("");
              }
            },
            onSubmit: (markdown) => {
              if (canSubmit && (canSubmitEmpty || markdown.trim() !== "")) {
                onSubmit(markdown.slice(0, TEXT_MAX));
              }
            },
          }}
          onChange={onTextChange}
          placeholder={placeholder}
          ref={field}
          value={text}
        />

        {allowSectionCommand ? (
          <InputGroupAddon align="inline-end" aria-live="polite">
            {entry?.kind === "section" ? (
              <SectionCommandChip
                existing={existingSection}
                name={entry.name}
              />
            ) : null}
          </InputGroupAddon>
        ) : null}
      </InputGroup>

      <div className="flex shrink-0 items-center justify-between gap-2">
        <span className="text-muted-foreground truncate text-xs">
          {footerHint}
        </span>
        <Button
          disabled={!canSubmit}
          onClick={() => {
            if (canSubmit) {
              onSubmit(text.slice(0, TEXT_MAX));
            }
          }}
          size="xs"
          type="button"
        >
          {isSectionCommand ? "Switch" : submitLabel}
        </Button>
      </div>
    </div>
  );
};
