import {
  AppWindowIcon,
  Attachment01Icon,
  Calendar03Icon,
  CheckListIcon,
  CropIcon,
  Edit02Icon,
  PlusSignIcon,
  SidebarRightIcon,
  TextAlignLeftIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import type { AddMenuShortcuts, SectionSummary } from "@shared/contracts";
import { bindingText } from "@shared/keybindings";
import { DEFAULT_SECTION_NAME, parseComposer, sectionTag } from "@shared/shelf";
import type { SectionId } from "@shared/shelf";
import { keyText } from "@shared/shortcut";
import { useEffect, useImperativeHandle, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode, Ref } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
} from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import { Popover, PopoverAnchor } from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { isMac } from "@/shared/platform";
import { MarkdownField } from "@/shelf/markdown-field";
import type { MarkdownFieldHandle } from "@/shelf/markdown-field";
import type { AddActions } from "@/shelf/menus";

import {
  HashSectionPopoverContent,
  useHashAutocomplete,
} from "./hash-section-menu";
import { resolveSubmit } from "./resolve-submit";
import { SectionPicker } from "./section-picker";

export interface QuickCaptureComposerProps {
  readonly sections: readonly SectionSummary[];
  readonly activeSectionId: SectionId;
  readonly onSelectSection: (id: SectionId) => void;
  readonly shortcuts: AddMenuShortcuts;
  readonly text: string;
  readonly onTextChange: (text: string) => void;
  /** `sectionId` is set when a trailing #tag named another section. */
  readonly onSubmit: (markdown: string, sectionId?: SectionId) => void;
  readonly onCreateSection?: (name: string) => void;
  readonly onEscape: () => void;
  readonly placeholder: string;
  readonly ariaLabel: string;
  readonly canSubmitEmpty?: boolean;
  readonly allowSectionCommand?: boolean;
  /** Whether a typed `# Name` or bare `#Section` switches sections; a trailing `#Section` tag follows it too, so with a selection a typed `#tag` stays in the note, and the `#` menu follows `allowSectionCommand`. */
  readonly typedSectionCommand?: boolean;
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
        shortcut={shortcuts.attachFiles ?? undefined}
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
      {actions.takeScreenshot === undefined ? null : (
        <DropdownMenuItem
          onSelect={() => {
            actions.takeScreenshot?.();
          }}
          shortcut={shortcuts.takeScreenshot ?? undefined}
        >
          <HugeiconsIcon icon={CropIcon} />
          Take Screenshot
        </DropdownMenuItem>
      )}
      {actions.details === undefined ? null : (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => {
              actions.details?.description();
            }}
            shortcut={shortcuts.description ?? undefined}
          >
            <HugeiconsIcon icon={TextAlignLeftIcon} />
            Description
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              actions.details?.steps();
            }}
            shortcut={shortcuts.steps ?? undefined}
          >
            <HugeiconsIcon icon={CheckListIcon} />
            Next Steps
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              actions.details?.due();
            }}
            shortcut={shortcuts.due ?? undefined}
          >
            <HugeiconsIcon icon={Calendar03Icon} />
            Due Date…
          </DropdownMenuItem>
        </>
      )}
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

const commandHeld = (event: KeyboardEvent<HTMLDivElement>): boolean => {
  if (
    event.repeat ||
    event.nativeEvent.isComposing ||
    event.altKey ||
    event.shiftKey
  ) {
    return false;
  }

  return isMac
    ? event.metaKey && !event.ctrlKey
    : event.ctrlKey && !event.metaKey;
};

const isPickerKey = (event: KeyboardEvent<HTMLDivElement>): boolean =>
  commandHeld(event) && event.key.toLowerCase() === "s";

const sectionIndexForKey = (event: KeyboardEvent<HTMLDivElement>): number =>
  commandHeld(event) && /^[1-9]$/u.test(event.key) ? Number(event.key) - 1 : -1;

const defaultHint = (withSections: boolean): string =>
  withSections
    ? `↩ Save · ⇧↩ New line · ${keyText("CommandOrControl+S", isMac)} Section`
    : "↩ Save · ⇧↩ New line";

const commandSectionName = (
  isTagSwitch: boolean,
  tagName: string | null,
  entry: ReturnType<typeof parseComposer> | null
): string | null => {
  if (isTagSwitch) {
    return tagName;
  }

  return entry?.kind === "section" ? entry.name : null;
};

/** The "# Name" command or trailing #tag the text currently holds, if sections are enabled. */
const inspectText = (
  text: string,
  sections: readonly SectionSummary[],
  allowTag: boolean,
  allowCommand: boolean,
  canSubmitEmpty: boolean
) => {
  const entry = allowCommand ? parseComposer(text) : null;
  const tag = allowTag ? sectionTag(text, sections) : null;

  const isTagSwitch =
    allowCommand && !canSubmitEmpty && tag !== null && tag.text === "";

  const sectionName = commandSectionName(isTagSwitch, tag?.name ?? null, entry);
  const submitSections = allowTag ? sections : [];

  const submittable =
    isTagSwitch ||
    ((canSubmitEmpty || text.trim() !== "") &&
      resolveSubmit(text, submitSections, canSubmitEmpty) !== null);

  return {
    existingSection:
      isTagSwitch ||
      (sectionName !== null &&
        sections.some(
          (section) => section.name.toLowerCase() === sectionName.toLowerCase()
        )),
    sectionName,
    submitSections,
    submittable,
  };
};

/**
 * Shared floating-window composer with a section switcher, "+" attach menu,
 * Markdown field and footer submit action.
 */
export const QuickCaptureComposer = ({
  activeSectionId,
  addActions,
  allowSectionCommand = true,
  typedSectionCommand = allowSectionCommand,
  ariaLabel,
  autoFocus = false,
  canSubmitEmpty = false,
  className,
  editorClassName,
  fieldRef,
  footerHint,
  headerExtra,
  onCreateSection,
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

  const activeSection =
    sections.find((section) => section.id === activeSectionId) ?? sections[0];

  const activeSectionName = activeSection?.name ?? DEFAULT_SECTION_NAME;

  const { existingSection, sectionName, submitSections, submittable } =
    inspectText(
      text,
      sections,
      typedSectionCommand,
      typedSectionCommand,
      canSubmitEmpty
    );

  const focusField = (): void => {
    requestAnimationFrame(() => {
      field.current?.focus();
    });
  };

  const hash = useHashAutocomplete({
    enabled: allowSectionCommand && !sectionMenuOpen && !addMenuOpen,
    onCreateSection,
    onPicked: focusField,
    onSelectSection,
    onTextChange,
    sections,
    text,
  });

  const anyMenuOpen = sectionMenuOpen || addMenuOpen || hash.open;

  useEffect(() => {
    if (anyMenuOpen !== menuOpenRef.current) {
      menuOpenRef.current = anyMenuOpen;
      latestMenuCallback.current?.(anyMenuOpen);
    }
  }, [anyMenuOpen]);

  const isSectionCommand = sectionName !== null;
  const canSubmit = !submitting && submittable;

  const submit = (markdown: string): void => {
    if (typedSectionCommand && !canSubmitEmpty) {
      const bareTag = sectionTag(markdown, submitSections);

      if (bareTag !== null && bareTag.text === "") {
        onSelectSection(bareTag.sectionId);
        onTextChange("");
        focusField();

        return;
      }
    }

    const resolved = resolveSubmit(markdown, submitSections, canSubmitEmpty);

    if (resolved !== null) {
      onSubmit(resolved.markdown, resolved.sectionId);
    }
  };

  const handleKeyDownCapture = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (hash.handleKeyDown(event)) {
      return;
    }

    if (allowSectionCommand && isPickerKey(event)) {
      event.preventDefault();
      event.stopPropagation();
      setSectionMenuOpen(true);

      return;
    }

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

    // The picker shows the old section: a pick by number closes it.
    if (sectionMenuOpen) {
      setSectionMenuOpen(false);
    }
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
        <SectionPicker
          activeSectionId={activeSectionId}
          activeSectionName={activeSectionName}
          field={field}
          onCreateSection={onCreateSection}
          onOpenChange={setSectionMenuOpen}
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
            <TooltipContent>
              Open Inset Shelf
              {shortcuts.toggleShelf === null ? null : (
                <Kbd>{bindingText(shortcuts.toggleShelf, isMac)}</Kbd>
              )}
            </TooltipContent>
          </Tooltip>
        </div>
      </div>

      <Popover modal={false} open={hash.open}>
        <PopoverAnchor asChild>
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
                onOpenChange={setAddMenuOpen}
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
                    submit(markdown);
                  }
                },
              }}
              onChange={(next) => {
                hash.onTextEdited(next);
                onTextChange(next);
              }}
              placeholder={placeholder}
              ref={field}
              value={text}
            />

            {allowSectionCommand ? (
              <InputGroupAddon align="inline-end" aria-live="polite">
                {sectionName === null ? null : (
                  <SectionCommandChip
                    existing={existingSection}
                    name={sectionName}
                  />
                )}
              </InputGroupAddon>
            ) : null}
          </InputGroup>
        </PopoverAnchor>
        <HashSectionPopoverContent
          activeSectionId={activeSectionId}
          highlight={hash.highlight}
          onDismiss={hash.handleDismiss}
          onHighlight={hash.handleHighlight}
          onPick={hash.handlePick}
          suggestions={hash.suggestions}
        />
      </Popover>

      <div className="flex shrink-0 items-center justify-between gap-2">
        <span className="text-muted-foreground truncate text-xs">
          {footerHint ?? defaultHint(allowSectionCommand)}
        </span>
        <Button
          disabled={!canSubmit}
          onClick={() => {
            if (canSubmit) {
              submit(text);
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
