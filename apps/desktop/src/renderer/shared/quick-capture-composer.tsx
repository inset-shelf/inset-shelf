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
import type {
  AddMenuShortcuts,
  ComposerAttachment,
  SectionSummary,
} from "@shared/contracts";
import { bindingText } from "@shared/keybindings";
import { DEFAULT_SECTION_NAME, parseComposer, sectionTag } from "@shared/shelf";
import type { SectionId } from "@shared/shelf";
import { keyText } from "@shared/shortcut";
import { useEffect, useId, useImperativeHandle, useRef, useState } from "react";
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

import { AttachmentStrip } from "./attachment-strip";
import {
  HashSectionPopoverContent,
  useHashAutocomplete,
} from "./hash-section-menu";
import { resolveSubmit } from "./resolve-submit";
import { SectionPicker } from "./section-picker";

/**
 * "panel": Quick Capture's floating card, with the section button, Open Inset Shelf and a footer.
 * "inline": the note field at the foot of the shelf, where the shelf shows the sections, so a
 * "#" picks one and menus open upward.
 */
export type ComposerLayout = "panel" | "inline";

export interface QuickCaptureComposerProps {
  readonly layout?: ComposerLayout;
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
  /** Open Inset Shelf in the panel's header; the inline field has none. */
  readonly onOpenShelf?: () => void;
  readonly onMenuOpenChange?: (open: boolean) => void;
  readonly onFocusChange?: (focused: boolean) => void;
  readonly autoFocus?: boolean;
  readonly fieldRef?: Ref<MarkdownFieldHandle>;
  readonly className?: string;
  readonly editorClassName?: string;
  readonly footerHint?: ReactNode;
  readonly headerExtra?: ReactNode;
  readonly submitLabel?: string;
  /** Screenshots and pictures waiting to be saved with the note, shown above it. */
  readonly attachments?: readonly ComposerAttachment[];
  readonly onRemoveAttachment?: (id: string) => void;
  /** ↑ in an empty field (inline): the shelf moves into its list. */
  readonly onLeaveUp?: () => void;
  /** The tutorial's anchor on the "+". */
  readonly addButtonProps?: Record<string, string>;
  /** Under the note: its Description, Next Steps and Due. */
  readonly children?: ReactNode;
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
  buttonProps,
  field,
  onOpenChange,
  open,
  shortcuts,
  side,
}: {
  readonly actions: AddActions;
  readonly buttonProps?: Record<string, string>;
  readonly side: "top" | "bottom";
  readonly shortcuts: AddMenuShortcuts;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly field: { readonly current: MarkdownFieldHandle | null };
}) => {
  // A detail field takes focus as it appears, so it is added once the menu has closed: a closing menu
  // moves focus to itself as the pointer leaves its item, and would take it from the new field.
  const pendingDetail = useRef<(() => void) | null>(null);

  const addDetail = (add: (() => void) | undefined): void => {
    pendingDetail.current = add ?? null;
  };

  return (
    <DropdownMenu modal={false} onOpenChange={onOpenChange} open={open}>
      <DropdownMenuTrigger asChild>
        <InputGroupButton aria-label="Add" size="icon-xs" {...buttonProps}>
          <HugeiconsIcon icon={PlusSignIcon} />
        </InputGroupButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        onCloseAutoFocus={(event) => {
          const add = pendingDetail.current;

          pendingDetail.current = null;

          if (add === null) {
            restoreFieldFocus(field, event);
          } else {
            event.preventDefault();
            add();
          }
        }}
        side={side}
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
        {actions.details === undefined ? null : (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => {
                addDetail(actions.details?.description);
              }}
              shortcut={shortcuts.description ?? undefined}
            >
              <HugeiconsIcon icon={TextAlignLeftIcon} />
              Description
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                addDetail(actions.details?.steps);
              }}
              shortcut={shortcuts.steps ?? undefined}
            >
              <HugeiconsIcon icon={CheckListIcon} />
              Next Steps
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                addDetail(actions.details?.due);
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
};

const SectionCommandChip = ({
  existing,
  name,
}: {
  readonly existing: boolean;
  readonly name: string | null;
}) =>
  name === null ? null : (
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

/** The active section's name, or the first's when it is gone. */
const sectionNameOf = (
  sections: readonly SectionSummary[],
  id: SectionId
): string =>
  (sections.find((section) => section.id === id) ?? sections[0])?.name ??
  DEFAULT_SECTION_NAME;

/** ⌘S opens the section picker and ⌘1–9 picks a section; null for any other key. */
const sectionKey = (
  event: KeyboardEvent<HTMLDivElement>,
  sections: readonly SectionSummary[],
  withPicker: boolean
):
  | { readonly kind: "picker" }
  | { readonly kind: "section"; readonly id: SectionId }
  | null => {
  if (withPicker && isPickerKey(event)) {
    return { kind: "picker" };
  }

  const target = sections[sectionIndexForKey(event)];

  return target === undefined ? null : { id: target.id, kind: "section" };
};

const NO_ATTACHMENTS: readonly ComposerAttachment[] = [];

const OpenShelfButton = ({
  onOpenShelf,
  toggleShelf,
}: {
  readonly onOpenShelf: () => void;
  readonly toggleShelf: string | null;
}) => (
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
      {toggleShelf === null ? null : (
        <Kbd>{bindingText(toggleShelf, isMac)}</Kbd>
      )}
    </TooltipContent>
  </Tooltip>
);

/** The section button, then whatever the window adds and Open Inset Shelf. */
const PanelHeader = ({
  children,
  extra,
  onOpenShelf,
  toggleShelf,
}: {
  readonly children: ReactNode;
  readonly extra: ReactNode;
  readonly onOpenShelf: (() => void) | undefined;
  readonly toggleShelf: string | null;
}) => (
  <div className="flex shrink-0 items-center justify-between gap-2">
    {children}
    <div className="flex shrink-0 items-center gap-1">
      {extra}
      {onOpenShelf === undefined ? null : (
        <OpenShelfButton onOpenShelf={onOpenShelf} toggleShelf={toggleShelf} />
      )}
    </div>
  </div>
);

/** The keys the field answers, which describe it to a screen reader, and Save. */
const PanelFooter = ({
  canSubmit,
  hint,
  hintId,
  label,
  onSubmit,
  switching,
  withSections,
}: {
  readonly canSubmit: boolean;
  readonly hint: ReactNode | undefined;
  readonly hintId: string;
  readonly label: string;
  readonly onSubmit: () => void;
  /** A "# Name" command: the button switches instead of saving. */
  readonly switching: boolean;
  readonly withSections: boolean;
}) => (
  <div className="flex shrink-0 items-center justify-between gap-2">
    <span
      className="text-muted-foreground min-w-0 truncate text-xs"
      id={hintId}
    >
      {hint ?? <DefaultHint withSections={withSections} />}
    </span>
    <Button
      disabled={!canSubmit}
      onClick={() => {
        if (canSubmit) {
          onSubmit();
        }
      }}
      size="xs"
      type="button"
    >
      {switching ? "Switch" : label}
    </Button>
  </div>
);

/** One key and what it does, in the footer. */
const Hint = ({
  keys,
  label,
}: {
  readonly keys: string;
  readonly label: string;
}) => (
  <span className="whitespace-nowrap">
    <span className="text-foreground/75 font-medium">{keys}</span> {label}
  </span>
);

const Dot = () => <span aria-hidden="true"> · </span>;

/** The keys the field answers, read out with it by a screen reader. */
const DefaultHint = ({ withSections }: { readonly withSections: boolean }) => (
  <>
    <Hint keys="↩" label="Save" />
    <Dot />
    <Hint keys="⇧↩" label="New line" />
    {withSections ? (
      <>
        <Dot />
        <Hint keys="#" label="Tag" />
        <span className="sr-only">
          {" "}
          (type # and a section’s name to file the note there)
        </span>
        <Dot />
        <Hint keys={keyText("CommandOrControl+S", isMac)} label="Section" />
      </>
    ) : null}
  </>
);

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
  addButtonProps,
  attachments = NO_ATTACHMENTS,
  children,
  layout = "panel",
  onLeaveUp,
  onRemoveAttachment,
  allowSectionCommand = true,
  typedSectionCommand = allowSectionCommand,
  ariaLabel,
  autoFocus = false,
  canSubmitEmpty: canSubmitEmptyProp = false,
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
  const hintId = useId();
  const panel = layout === "panel";
  // Menus open away from the window's edge: below the floating card, above the field at the shelf's foot.
  const side = panel ? "bottom" : "top";
  // Pictures are worth saving without words, as is a captured selection.
  const canSubmitEmpty = canSubmitEmptyProp || attachments.length > 0;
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

  const activeSectionName = sectionNameOf(sections, activeSectionId);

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
    // Inline, the shelf around the field answers the section keys itself.
    if (hash.handleKeyDown(event) || !panel) {
      return;
    }

    const key = sectionKey(event, sections, allowSectionCommand);

    if (key === null) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    if (key.kind === "picker") {
      setSectionMenuOpen(true);
    } else {
      onSelectSection(key.id);
      // The picker shows the old section: a pick by number closes it.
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
      {panel ? (
        <PanelHeader
          extra={headerExtra}
          onOpenShelf={onOpenShelf}
          toggleShelf={shortcuts.toggleShelf}
        >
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
        </PanelHeader>
      ) : null}

      <Popover modal={false} open={hash.open}>
        <PopoverAnchor asChild>
          <InputGroup
            className="h-auto min-h-0 flex-1 flex-col items-stretch"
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
            <AttachmentStrip
              attachments={attachments}
              onRemove={(id) => {
                onRemoveAttachment?.(id);
                field.current?.focus();
              }}
            />
            <div className="flex w-full min-w-0 items-start">
              <InputGroupAddon align="inline-start-top">
                <ComposerAddMenu
                  actions={addActions}
                  buttonProps={addButtonProps}
                  field={field}
                  onOpenChange={setAddMenuOpen}
                  open={addMenuOpen}
                  shortcuts={shortcuts}
                  side={side}
                />
              </InputGroupAddon>

              <MarkdownField
                ariaDescribedBy={panel ? hintId : undefined}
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
                  onLeaveUp,
                  onSubmit: (markdown) => {
                    if (
                      canSubmit &&
                      (canSubmitEmpty || markdown.trim() !== "")
                    ) {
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
                  <SectionCommandChip
                    existing={existingSection}
                    name={sectionName}
                  />
                </InputGroupAddon>
              ) : null}
            </div>
          </InputGroup>
        </PopoverAnchor>
        <HashSectionPopoverContent
          activeSectionId={activeSectionId}
          highlight={hash.highlight}
          onDismiss={hash.handleDismiss}
          onHighlight={hash.handleHighlight}
          onPick={hash.handlePick}
          side={side}
          suggestions={hash.suggestions}
        />
      </Popover>

      {children}

      {panel ? (
        <PanelFooter
          canSubmit={canSubmit}
          hint={footerHint}
          hintId={hintId}
          label={submitLabel}
          switching={isSectionCommand}
          withSections={allowSectionCommand}
          onSubmit={() => {
            submit(text);
          }}
        />
      ) : null}
    </div>
  );
};
