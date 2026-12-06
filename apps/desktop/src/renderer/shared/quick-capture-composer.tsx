import {
  ArrowDown01Icon,
  Cancel01Icon,
  PlusSignIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import type {
  AddMenuShortcuts,
  ComposerAttachment,
  NoteSection,
  SectionSummary,
} from "@shared/contracts";
import { DEFAULT_SECTION_NAME, TEXT_MAX } from "@shared/shelf";
import type { SectionId } from "@shared/shelf";
import { useEffect, useId, useImperativeHandle, useRef, useState } from "react";
import type { ReactNode, Ref } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
} from "@/components/ui/input-group";
import { Popover, PopoverAnchor } from "@/components/ui/popover";
import { MarkdownField } from "@/shelf/markdown-field";
import type { MarkdownFieldHandle } from "@/shelf/markdown-field";
import type { AddActions } from "@/shelf/menus";

import { AttachmentStrip } from "./attachment-strip";
import {
  HashSectionPopoverContent,
  useHashAutocomplete,
} from "./hash-section-menu";
import { SectionPicker } from "./section-picker";

/**
 * "capture": Quick Capture and the screenshot card. The note is the one box; under it, the pictures
 * waiting with it, then one footer row: "Save to" the section menu, the Add menu, the keys as quiet
 * text, and Save. Every control there is a labelled button; the window draws what is captured above.
 * "inline": the note field at the foot of the shelf, where the shelf shows the sections, so a
 * "#" picks one and menus open upward.
 */
export type ComposerLayout = "capture" | "inline";

/** An entry of the Add menu's last group, "This capture": what changes what is saved, and Open in Shelf. */
export interface CaptureMenuItem {
  readonly label: string;
  readonly onSelect: () => void;
  readonly shortcut?: string | null;
}

export interface QuickCaptureComposerProps {
  readonly layout?: ComposerLayout;
  readonly sections: readonly SectionSummary[];
  /** Where new items go: the note's section until one is picked for it. */
  readonly defaultSectionId: SectionId;
  /** The section picked for this note with "#" or the section button; null for the default. */
  readonly noteSection: NoteSection | null;
  /** "#feedback" offers Add as Feedback: the note goes to the Inset team's feedback, not the shelf. */
  readonly allowFeedback?: boolean;
  readonly onNoteSectionChange: (section: NoteSection | null) => void;
  readonly shortcuts: AddMenuShortcuts;
  readonly text: string;
  readonly onTextChange: (text: string) => void;
  readonly onSubmit: (markdown: string) => void;
  readonly onEscape: () => void;
  readonly placeholder: string;
  readonly ariaLabel: string;
  readonly canSubmitEmpty?: boolean;
  readonly submitting?: boolean;
  readonly addActions: AddActions;
  readonly onMenuOpenChange?: (open: boolean) => void;
  readonly onFocusChange?: (focused: boolean) => void;
  readonly autoFocus?: boolean;
  readonly fieldRef?: Ref<MarkdownFieldHandle>;
  readonly className?: string;
  readonly editorClassName?: string;
  /** Capture: the quiet words left of Save, in place of its keys. */
  readonly footerHint?: ReactNode;
  /** Capture: the keys show as quiet text beside Save; false where there is no room, as on the card. */
  readonly keysShown?: boolean;
  /** Capture: the Add menu's "This capture" group. */
  readonly captureItems?: readonly CaptureMenuItem[];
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
  /** Shown at the end of the field's line, such as the shelf's from-here chip. */
  readonly fieldEnd?: ReactNode;
  /** Directly under the field, on a row of its own, such as the source chip. */
  readonly underField?: ReactNode;
}

const restoreFieldFocus = (
  field: { readonly current: MarkdownFieldHandle | null },
  event: Event
): void => {
  event.preventDefault();
  field.current?.focus();
};

/** A menu item with its key as right-aligned text; no icons on menu items. */
const KeyedItem = ({
  children,
  onSelect,
  shortcut,
}: {
  readonly children: ReactNode;
  readonly onSelect: () => void;
  readonly shortcut?: string | null | undefined;
}) => (
  <DropdownMenuItem onSelect={onSelect} shortcut={shortcut ?? undefined}>
    {children}
  </DropdownMenuItem>
);

/** Capture's Add menu: details, then what joins the note, then what changes this capture. */
const CaptureAddItems = ({
  actions,
  addDetail,
  items,
  shortcuts,
}: {
  readonly actions: AddActions;
  readonly addDetail: (add: (() => void) | undefined) => void;
  readonly items: readonly CaptureMenuItem[];
  readonly shortcuts: AddMenuShortcuts;
}) => (
  <>
    {actions.details === undefined ? null : (
      <>
        <DropdownMenuGroup>
          <KeyedItem
            onSelect={() => {
              addDetail(actions.details?.due);
            }}
            shortcut={shortcuts.due}
          >
            Due Date…
          </KeyedItem>
          <KeyedItem
            onSelect={() => {
              addDetail(actions.details?.steps);
            }}
            shortcut={shortcuts.steps}
          >
            Next Steps
          </KeyedItem>
          <KeyedItem
            onSelect={() => {
              addDetail(actions.details?.description);
            }}
            shortcut={shortcuts.description}
          >
            Description
          </KeyedItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
      </>
    )}
    <DropdownMenuGroup>
      <KeyedItem
        onSelect={() => {
          actions.newWindowLink();
        }}
        shortcut={shortcuts.newWindowLink}
      >
        {actions.newWindowLinkLabel ?? "New Window Link…"}
      </KeyedItem>
      {actions.takeScreenshot === undefined ? null : (
        <KeyedItem
          onSelect={() => {
            actions.takeScreenshot?.();
          }}
          shortcut={shortcuts.takeScreenshot}
        >
          Take Screenshot
        </KeyedItem>
      )}
      <KeyedItem
        onSelect={() => {
          actions.attachFiles();
        }}
        shortcut={shortcuts.attachFiles}
      >
        Attach Files
      </KeyedItem>
      <KeyedItem
        onSelect={() => {
          actions.newDrawing();
        }}
        shortcut={shortcuts.newDrawing}
      >
        New Drawing
      </KeyedItem>
      {actions.pasteImage === undefined ? null : (
        <KeyedItem
          onSelect={() => {
            actions.pasteImage?.();
          }}
        >
          Paste Image
        </KeyedItem>
      )}
    </DropdownMenuGroup>
    {items.length === 0 ? null : (
      <>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>This capture</DropdownMenuLabel>
          {items.map((item) => (
            <KeyedItem
              key={item.label}
              onSelect={() => {
                item.onSelect();
              }}
              shortcut={item.shortcut}
            >
              {item.label}
            </KeyedItem>
          ))}
        </DropdownMenuGroup>
      </>
    )}
  </>
);

const ComposerAddMenu = ({
  actions,
  buttonProps,
  capture = false,
  captureItems = NO_ITEMS,
  field,
  onOpenChange,
  open,
  shortcuts,
  side,
}: {
  readonly capture?: boolean;
  readonly captureItems?: readonly CaptureMenuItem[];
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
        {/* "+" in the shelf's note field; a labelled "Add ⌄" in capture. */}
        {capture ? (
          <Button size="xs" type="button" variant="outline" {...buttonProps}>
            Add
            <HugeiconsIcon
              className="text-muted-foreground"
              data-icon="inline-end"
              icon={ArrowDown01Icon}
            />
          </Button>
        ) : (
          <InputGroupButton aria-label="Add" size="icon-xs" {...buttonProps}>
            <HugeiconsIcon icon={PlusSignIcon} />
          </InputGroupButton>
        )}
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
        {capture ? (
          <CaptureAddItems
            actions={actions}
            addDetail={addDetail}
            items={captureItems}
            shortcuts={shortcuts}
          />
        ) : (
          <>
            <DropdownMenuItem
              onSelect={() => {
                actions.attachFiles();
              }}
              shortcut={shortcuts.attachFiles ?? undefined}
            >
              Attach Files
            </DropdownMenuItem>
            {actions.takeScreenshot === undefined ? null : (
              <DropdownMenuItem
                onSelect={() => {
                  actions.takeScreenshot?.();
                }}
                shortcut={shortcuts.takeScreenshot ?? undefined}
              >
                Take Screenshot
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              onSelect={() => {
                actions.newDrawing();
              }}
              shortcut={shortcuts.newDrawing ?? undefined}
            >
              New Drawing
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                actions.newWindowLink();
              }}
              shortcut={shortcuts.newWindowLink ?? undefined}
            >
              {actions.newWindowLinkLabel ?? "New Window Link…"}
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
                  Description
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    addDetail(actions.details?.steps);
                  }}
                  shortcut={shortcuts.steps ?? undefined}
                >
                  Next Steps
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    addDetail(actions.details?.due);
                  }}
                  shortcut={shortcuts.due ?? undefined}
                >
                  Due Date…
                </DropdownMenuItem>
              </>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

/** Save, or Save Feedback for a "#feedback" note. */
const submitLabelFor = (section: NoteSection | null, label: string): string =>
  section !== null && "feedback" in section ? "Save Feedback" : label;

/** Add as Feedback in the "#" list, where the field offers it. */
const feedbackPick = (
  allowed: boolean | undefined,
  change: (section: NoteSection | null) => void
): (() => void) | undefined =>
  allowed === true
    ? () => {
        change({ feedback: true });
      }
    : undefined;

/** Where a "#feedback" note goes, as the section button and the chip name it. */
const FEEDBACK_NAME = "Feedback";

/** A section's name by id, or the first section's when it is gone. */
const sectionNameOf = (
  sections: readonly SectionSummary[],
  id: SectionId
): string =>
  (sections.find((section) => section.id === id) ?? sections[0])?.name ??
  DEFAULT_SECTION_NAME;

/** The name of where this note goes: its picked section, a new one's name, or the default. */
const noteSectionName = (
  sections: readonly SectionSummary[],
  defaultSectionId: SectionId,
  section: NoteSection | null
): string => {
  if (section === null) {
    return sectionNameOf(sections, defaultSectionId);
  }

  if ("feedback" in section) {
    return FEEDBACK_NAME;
  }

  return "newSection" in section
    ? section.newSection
    : sectionNameOf(sections, section.sectionId);
};

/** The section ticked in the lists: the note's own, or the default; none for a section still to make. */
const pickedSectionId = (
  defaultSectionId: SectionId,
  section: NoteSection | null
): SectionId | null => {
  if (section === null) {
    return defaultSectionId;
  }

  return "sectionId" in section ? section.sectionId : null;
};

/**
 * Inline (the shelf's note field, which has no section button): the section picked for this note,
 * with ✕ to go back to the default. Backspace at the start of the note removes it too.
 */
const NoteSectionChip = ({
  defaultName,
  name,
  onRemove,
}: {
  readonly defaultName: string;
  readonly name: string;
  readonly onRemove: () => void;
}) => (
  <span className="bg-pin/14 text-pin-ink dark:bg-pin/22 inline-flex h-6 max-w-40 min-w-0 shrink-0 items-center gap-0.5 rounded-md pr-0.5 pl-1.5 text-xs font-medium">
    <span className="truncate">
      <span aria-hidden="true">#</span>
      {name}
    </span>
    <InputGroupButton
      aria-label={`Remove section ${name}: the note goes to ${defaultName}`}
      className="size-5"
      onClick={onRemove}
      size="icon-xs"
    >
      <HugeiconsIcon icon={Cancel01Icon} size={12} />
    </InputGroupButton>
  </span>
);

const NO_ATTACHMENTS: readonly ComposerAttachment[] = [];

const NO_ITEMS: readonly CaptureMenuItem[] = [];

/** Only the inline field shows the note's section as a chip; Quick Capture's button shows it there. */
const showsChip = (
  layout: ComposerLayout,
  section: NoteSection | null
): boolean => layout === "inline" && section !== null;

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

/** The keys the panel answers, as quiet text: read out with the field by a screen reader. */
const CaptureHint = () => (
  <>
    <Hint keys="↩" label="Save" />
    <Dot />
    <Hint keys="esc" label="Close" />
    <span className="sr-only">
      {" "}
      (⇧↩ for a new line, type # to choose this note’s section)
    </span>
  </>
);

/** Capture's one footer row: "Save to" the section menu, the Add menu, the keys as quiet text, and Save. */
const CaptureFooter = ({
  addMenu,
  canSubmit,
  hint,
  hintId,
  keysShown,
  label,
  onSubmit,
  section,
  shown,
}: {
  readonly keysShown: boolean;
  readonly addMenu: ReactNode;
  readonly canSubmit: boolean;
  readonly hint: ReactNode | undefined;
  readonly hintId: string;
  readonly label: string;
  readonly onSubmit: () => void;
  readonly section: ReactNode;
  readonly shown: boolean;
}) =>
  shown ? (
    <div className="flex shrink-0 items-center gap-1.5">
      <span className="text-muted-foreground text-xs whitespace-nowrap">
        Save to
      </span>
      {section}
      {addMenu}
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <span
          className={cn(
            "text-muted-foreground text-xs whitespace-nowrap",
            !keysShown && "sr-only"
          )}
          id={hintId}
        >
          {hint ?? <CaptureHint />}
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
          {label}
        </Button>
      </div>
    </div>
  ) : null;

/** The "+" at the start of the note's line, in the shelf's note field. */
const FieldAdd = ({
  menu,
  shown,
}: {
  readonly menu: ReactNode;
  readonly shown: boolean;
}) =>
  shown ? (
    <InputGroupAddon align="inline-start-top">{menu}</InputGroupAddon>
  ) : null;

/** Focuses the note on a click into the field's empty space, not on its buttons or text. */
const focusOnBlankClick = (
  target: EventTarget,
  field: { readonly current: MarkdownFieldHandle | null }
): void => {
  if (
    !(
      target instanceof HTMLElement &&
      target.closest(
        "button, [role='menu'], [data-slot='input-group-addon'], .ProseMirror"
      ) !== null
    )
  ) {
    field.current?.focus();
  }
};

/** What shows at the end of the field's line, when there is something. */
/** A row of its own directly under the field, as for the source chip. */
const UnderField = ({ children }: { readonly children?: ReactNode }) =>
  children === undefined || children === null ? null : (
    <div className="flex min-w-0 shrink-0">{children}</div>
  );

const FieldEnd = ({ children }: { readonly children?: ReactNode }) =>
  children === undefined || children === null ? null : (
    <InputGroupAddon
      align="inline-end"
      aria-live="polite"
      className="ml-auto max-w-[calc(100%-0.5rem)] min-w-0 self-start pt-1 pl-2"
    >
      {children}
    </InputGroupAddon>
  );

/**
 * The note composer of Quick Capture and the screenshot card ("capture") and of the shelf's foot
 * ("inline"): the Add menu, the Markdown field, pictures waiting beside the note, and "#" to
 * choose this note's section.
 */
export const QuickCaptureComposer = ({
  addActions,
  addButtonProps,
  ariaLabel,
  attachments = NO_ATTACHMENTS,
  autoFocus = false,
  canSubmitEmpty: canSubmitEmptyProp = false,
  children,
  fieldEnd,
  underField,
  className,
  defaultSectionId,
  editorClassName,
  fieldRef,
  allowFeedback,
  captureItems,
  footerHint,
  keysShown = true,
  layout = "capture",
  noteSection,
  onEscape,
  onFocusChange,
  onLeaveUp,
  onMenuOpenChange,
  onNoteSectionChange,
  onRemoveAttachment,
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

  // The `#` list sits at the caret, like an inline suggestion, and follows it as the query grows.
  const caretAnchor = useRef({
    getBoundingClientRect: (): DOMRect =>
      field.current?.caretRect?.() ??
      field.current?.element()?.getBoundingClientRect() ??
      new DOMRect(),
  });

  const capture = layout === "capture";
  // Menus open away from the window's edge: below the floating card, above the field at the shelf's foot.
  const side = capture ? "bottom" : "top";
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

  const shownName = noteSectionName(sections, defaultSectionId, noteSection);
  const ticked = pickedSectionId(defaultSectionId, noteSection);

  const focusField = (): void => {
    requestAnimationFrame(() => {
      field.current?.focus();
    });
  };

  // A pick is for this note only; the default itself goes back to none.
  const pickSection = (id: SectionId): void => {
    onNoteSectionChange(id === defaultSectionId ? null : { sectionId: id });
  };

  const pickNewSection = (name: string): void => {
    const existing = sections.find(
      (section) => section.name.toLowerCase() === name.trim().toLowerCase()
    );

    if (existing === undefined) {
      onNoteSectionChange({ newSection: name.trim() });
    } else {
      pickSection(existing.id);
    }
  };

  const hash = useHashAutocomplete({
    enabled: !sectionMenuOpen && !addMenuOpen,
    onCreateSection: pickNewSection,
    onPickFeedback: feedbackPick(allowFeedback, onNoteSectionChange),
    onPicked: focusField,
    onSelectSection: pickSection,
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

  const canSubmit = !submitting && (canSubmitEmpty || text.trim() !== "");

  const submit = (markdown: string): void => {
    if (canSubmit && (canSubmitEmpty || markdown.trim() !== "")) {
      onSubmit(markdown.slice(0, TEXT_MAX));
    }
  };

  const chipShown = showsChip(layout, noteSection);

  // In the shelf's note field as its "+", in capture's footer as "Add ⌄".
  const addMenu = (
    <ComposerAddMenu
      actions={addActions}
      buttonProps={addButtonProps}
      capture={capture}
      captureItems={captureItems}
      field={field}
      onOpenChange={setAddMenuOpen}
      open={addMenuOpen}
      shortcuts={shortcuts}
      side={side}
    />
  );

  // Inside the shelf's note field; under the note in capture, each with its own Remove.
  const pictures = (
    <AttachmentStrip
      attachments={attachments}
      labelled={capture}
      onRemove={(id) => {
        onRemoveAttachment?.(id);
        field.current?.focus();
      }}
    />
  );

  const chip = chipShown ? (
    <InputGroupAddon align="inline-start-top" className="pl-0">
      <NoteSectionChip
        defaultName={sectionNameOf(sections, defaultSectionId)}
        name={shownName}
        onRemove={() => {
          onNoteSectionChange(null);
          field.current?.focus();
        }}
      />
    </InputGroupAddon>
  ) : null;

  return (
    <div
      className={cn("relative flex flex-col gap-2", className)}
      onBlurCapture={(event) => {
        const next = event.relatedTarget;

        if (!(next instanceof Node) || !event.currentTarget.contains(next)) {
          onFocusChange?.(false);
        }
      }}
      onFocusCapture={() => {
        onFocusChange?.(true);
      }}
      onKeyDownCapture={(event) => {
        hash.handleKeyDown(event);
      }}
    >
      <Popover modal={false} open={hash.open}>
        <PopoverAnchor virtualRef={caretAnchor} />
        <InputGroup
          className="h-auto min-h-0 flex-1 flex-col items-stretch"
          onClick={(event) => {
            focusOnBlankClick(event.target, field);
          }}
        >
          {capture ? null : pictures}
          {/* The note keeps at least half the line: a chip at its end that doesn't fit wraps under it. */}
          <div className="flex w-full min-w-0 flex-wrap items-start [&>:has(>[data-slot=input-group-control])]:min-w-1/2">
            <FieldAdd menu={addMenu} shown={!capture} />
            {chip}

            <MarkdownField
              ariaDescribedBy={capture ? hintId : undefined}
              ariaLabel={ariaLabel}
              autoFocus={autoFocus}
              className={cn("py-1.25 pr-2.5 pl-1.5", editorClassName)}
              controlSlot
              headingRules={false}
              keys={{
                // Inline, Backspace at the start of the note takes the section chip off.
                onBackspaceAtStart: chipShown
                  ? () => {
                      onNoteSectionChange(null);
                    }
                  : undefined,
                onEscape: (markdown) => {
                  if (markdown.trim() === "") {
                    onEscape();
                  } else {
                    onTextChange("");
                  }
                },
                onLeaveUp,
                onSubmit: submit,
              }}
              onChange={(next) => {
                hash.onTextEdited(next);
                onTextChange(next);
              }}
              placeholder={placeholder}
              ref={field}
              value={text}
            />
            <FieldEnd>{fieldEnd}</FieldEnd>
          </div>
        </InputGroup>
        <HashSectionPopoverContent
          activeSectionId={ticked}
          highlight={hash.highlight}
          onDismiss={hash.handleDismiss}
          onHighlight={hash.handleHighlight}
          onPick={hash.handlePick}
          side={side}
          suggestions={hash.suggestions}
        />
      </Popover>

      {capture ? pictures : null}

      <UnderField>{underField}</UnderField>

      {children}

      <CaptureFooter
        addMenu={addMenu}
        canSubmit={canSubmit}
        hint={footerHint}
        hintId={hintId}
        keysShown={keysShown}
        label={submitLabelFor(noteSection, submitLabel)}
        onSubmit={() => {
          submit(text);
        }}
        section={
          <SectionPicker
            activeSectionId={ticked}
            activeSectionName={shownName}
            field={field}
            onCreateSection={pickNewSection}
            onOpenChange={setSectionMenuOpen}
            onSelectSection={pickSection}
            open={sectionMenuOpen}
            sections={sections}
          />
        }
        shown={capture}
      />
    </div>
  );
};
