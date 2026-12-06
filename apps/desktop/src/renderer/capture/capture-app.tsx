import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { noteStepRoom } from "@shared/capture-details";
import type {
  CaptureCommand,
  CapturePrototype,
  CaptureSelection,
  CaptureSubmitResult,
  CaptureView,
  ComposerAttachment,
  NoteSection,
} from "@shared/contracts";
import { bindingText } from "@shared/keybindings";
import { TEXT_MAX } from "@shared/shelf";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode, Ref } from "react";

import { Kbd } from "@/components/ui/kbd";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { addFiles, captureBridge } from "@/shared/bridge";
import { ComposerDetails } from "@/shared/composer-details";
import { NoteStepsHint } from "@/shared/note-steps-hint";
import { isMac } from "@/shared/platform";
import {
  OpenShelfButton,
  QuickCaptureComposer,
} from "@/shared/quick-capture-composer";
import type { QuickCaptureComposerProps } from "@/shared/quick-capture-composer";
import { SourceChip, useSourceChip } from "@/shared/source-chip";
import { useComposerDetails } from "@/shared/use-composer-details";
import { usePushedView } from "@/shared/use-pushed-view";
import { useQuietCountdown } from "@/shared/use-quiet-countdown";
import type { MarkdownFieldHandle } from "@/shelf/markdown-field";

import { LinkedWindows, useLinkedWindows } from "./capture-context";

const api = captureBridge();

const CAPTURE_OUTER_PAD_Y = 24;

// Room under the panel for the "+" menu (seven entries and a separator), and for Pick a date…'s calendar.
const CAPTURE_MENU_ROOM = 250;
const CAPTURE_CALENDAR_ROOM = 330;
const CAPTURE_MIN_FIT = 80;
const CAPTURE_MAX_FIT = 700;

const load = async (): Promise<CaptureView | null> => await api.getView();

const subscribe = (listener: (view: CaptureView | null) => void) =>
  api.on("view", listener);

const hasFiles = (event: DragEvent): boolean =>
  event.dataTransfer?.types.includes("Files") === true;

/** With a selection, pictures or windows, Save works with no words; otherwise the field invites a note. */
const placeholderFor = (selectionVisible: boolean, waiting: number): string =>
  selectionVisible || waiting > 0
    ? "Add a note or press ↩ to save…"
    : "Jot down a thought, or #section…";

/** A prototype's pills that add a detail field, in the footer's order: one click, and gone once the field shows. */
const DETAIL_PILLS = [
  { field: "due", label: "Due" },
  { field: "steps", label: "Steps" },
  { field: "description", label: "Description" },
] as const;

const DetailPills = ({
  onAdd,
  open,
}: {
  readonly onAdd: (field: "due" | "steps" | "description") => void;
  /** The fields as they stand: null while one isn't shown. */
  readonly open: {
    readonly due: unknown;
    readonly steps: unknown;
    readonly description: unknown;
  };
}) =>
  DETAIL_PILLS.map(({ field, label }) =>
    open[field] === null ? (
      <Button
        key={field}
        onClick={() => {
          onAdd(field);
        }}
        size="xs"
        type="button"
        variant="quiet"
      >
        {label}
      </Button>
    ) : null
  );

/** B's quiet panel: how long until it saves itself, and how to keep it. */
const QuietLine = ({
  hovered,
  seconds,
}: {
  readonly hovered: boolean;
  readonly seconds: number;
}) => (
  <output className="text-muted-foreground min-w-0 truncate text-xs">
    {hovered ? "Held while you point at it" : `Saves in ${seconds} s`}
    <span aria-hidden="true"> · </span>
    Click to write
  </output>
);

/** Room under the panel for whatever popup is open. */
const popupRoom = (menuOpen: boolean, calendarOpen: boolean): number => {
  if (calendarOpen) {
    return CAPTURE_CALENDAR_ROOM;
  }

  return menuOpen ? CAPTURE_MENU_ROOM : 0;
};

/** The quote of the selection, with ✕ to save the note without it, where that is offered. */
const SelectionQuote = ({
  onRemove,
  text,
}: {
  readonly onRemove: (() => void) | undefined;
  readonly text: string;
}) => (
  <div className="bg-muted/70 border-pin flex items-start gap-2 rounded-lg border-l-2 px-2.5 py-2">
    <p className="line-clamp-3 min-w-0 flex-1 text-sm leading-snug break-words">
      {text}
    </p>
    {onRemove === undefined ? null : (
      <Button
        aria-label="Remove captured text"
        className="shrink-0"
        onClick={onRemove}
        size="icon-xs"
        type="button"
        variant="ghost"
      >
        <HugeiconsIcon icon={Cancel01Icon} />
      </Button>
    )}
  </div>
);

/**
 * A prototype style's panel (src/shared/capture-style.ts): where it came from heads it, then the
 * selection, the note and one footer row. B shows it without the keyboard and counts down to Save;
 * pointing at it holds the count, and a click takes the keyboard. A's edit names what it adds to,
 * and keeps the saved item's words and source as they are.
 */
const PrototypeDialog = ({
  children,
  composerProps,
  corner,
  error,
  onEscapeKey,
  onRemoveSelection,
  onSaveNow,
  panelRef,
  pills,
  placeholder,
  prototype,
  selection,
  seq,
  source,
}: {
  /** Under the note: linked windows and the detail fields. */
  readonly children: ReactNode;
  readonly composerProps: QuickCaptureComposerProps;
  readonly corner: ReactNode;
  readonly error: string | null;
  readonly onEscapeKey: (event: KeyboardEvent<HTMLDialogElement>) => void;
  readonly onRemoveSelection: () => void;
  readonly onSaveNow: () => void;
  readonly panelRef: Ref<HTMLDialogElement>;
  /** The note field's placeholder, when not editing a saved item. */
  readonly placeholder: string;
  readonly pills: ReactNode;
  readonly prototype: CapturePrototype;
  readonly selection: CaptureSelection | null;
  readonly seq: number;
  readonly source: ReturnType<typeof useSourceChip>;
}) => {
  const editing = prototype.editing !== undefined;

  // B: the quiet panel saves itself as Return would, unless the user points at it or takes it.
  const countdown = useQuietCountdown(prototype.quietMs, onSaveNow);

  // The keyboard came: by a click, or the capture keys again, which main turns into focus.
  const keyboardCame = useEffectEvent(() => {
    countdown.stop();
  });

  useEffect(() => {
    const onFocus = (): void => {
      keyboardCame();
    };

    window.addEventListener("focus", onFocus);

    return () => {
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  const chip = editing ? <SourceChip label={source.label} /> : source.chip;

  return (
    <dialog
      aria-label="Quick capture"
      className="bg-popover text-popover-foreground border-foreground/15 relative m-0 flex w-full flex-col gap-2 overflow-hidden rounded-xl border p-3 shadow-lg"
      data-capture-style={prototype.style}
      data-quiet={countdown.running ? "" : undefined}
      onKeyDown={onEscapeKey}
      onPointerDownCapture={() => {
        // A click on the quiet panel takes the keyboard: main gives it, and the countdown stops.
        if (countdown.running) {
          countdown.stop();
          api.takeKeyboard(seq);
        }
      }}
      onPointerEnter={() => {
        countdown.hover(true);
      }}
      onPointerLeave={() => {
        countdown.hover(false);
      }}
      open
      ref={panelRef}
    >
      <div className="flex min-h-6 min-w-0 items-center gap-1.5">
        {editing ? (
          <span className="text-xs font-medium whitespace-nowrap">
            {prototype.editing}
          </span>
        ) : null}
        {source.shown ? chip : null}
        {countdown.running ? (
          <QuietLine
            hovered={countdown.hovered}
            seconds={countdown.secondsLeft}
          />
        ) : null}
        <div className="ml-auto flex shrink-0 items-center gap-1">{corner}</div>
      </div>

      {selection === null ? null : (
        <SelectionQuote
          onRemove={editing ? undefined : onRemoveSelection}
          text={selection.text}
        />
      )}

      <QuickCaptureComposer
        {...composerProps}
        autoFocus={!countdown.running}
        footerPills={pills}
        layout="compact"
        placeholder={editing ? "Add a note to it…" : placeholder}
      >
        {children}
      </QuickCaptureComposer>

      {error === null ? null : (
        <p className="text-destructive text-xs" role="alert">
          {error}
        </p>
      )}

      {countdown.running ? (
        <div
          aria-hidden="true"
          className="bg-pin absolute bottom-0 left-0 h-0.5 w-(--quiet-left) transition-all duration-100 ease-linear"
          style={{ "--quiet-left": `${countdown.fraction * 100}%` }}
        />
      ) : null}
    </dialog>
  );
};

const CapturePanel = ({ view }: { readonly view: CaptureView }) => {
  const [text, setText] = useState(view.draft?.text ?? "");
  const [keepSelection, setKeepSelection] = useState(view.selection !== null);

  const linkedWindows = useLinkedWindows(view.windows);
  const { kept: keptWindows, windows } = linkedWindows;

  const [composerMenuOpen, setComposerMenuOpen] = useState(false);

  // The section this note goes to, picked with "#" or the section button; null for the default.
  const [noteSection, setNoteSection] = useState<NoteSection | null>(
    view.draft?.section ?? null
  );

  const [attachments, setAttachments] = useState<readonly ComposerAttachment[]>(
    view.draft?.attachments ?? []
  );

  const fields = useComposerDetails(view.draft?.details);
  const { addField, calendarOpen, details, dueMenuOpen } = fields;
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(view.error ?? null);
  const panelRef = useRef<HTMLDialogElement>(null);
  const fieldRef = useRef<MarkdownFieldHandle>(null);

  const selectionVisible = view.selection !== null && keepSelection;

  // The selection names its own source; without one shown, the chip does.
  // One chip for where the note came from, with or without a selection.
  const sourceChip = useSourceChip({
    onRemoved: () => {
      fieldRef.current?.focus();
    },
    keepAtFirst: view.draft?.keepSource ?? true,
    selection: view.selection,
    source: view.source,
  });

  const keepSource = sourceChip.keep;

  const menuOpen = composerMenuOpen || dueMenuOpen || calendarOpen;

  const detailsFilled = fields.filled;

  const hasDraft = [
    text.trim() !== "",
    detailsFilled,
    attachments.length > 0,
    windows.length > 0,
  ].some(Boolean);

  // What main keeps aside when an action hides the window, to put back on its next open.
  const draft = () => ({
    attachments: attachments.map((attachment) => attachment.id),
    // Keeping bullets as note text goes with the words, though it fills no field.
    details: detailsFilled || details.keepBullets === true ? details : null,
    keepSelection,
    keepSource,
    section: noteSection,
    text: text.slice(0, TEXT_MAX),
    windows: keptWindows,
  });

  useEffect(() => {
    api.setHasDraft(hasDraft);
  }, [hasDraft]);

  // Main makes room under the window for an open menu.
  useEffect(() => {
    api.menuOpen(menuOpen);
  }, [menuOpen]);

  // Main hides this window for the selection, keeping the draft aside: a cancel or failure reopens it with it.
  const takeScreenshot = (): void => {
    void (async () => {
      try {
        const result = await api.takeScreenshot({
          draft: draft(),
          seq: view.seq,
        });

        if (!result.ok && result.message !== "") {
          setError(result.message);
        }
      } catch {
        // The window was replaced meanwhile.
      }
    })();
  };

  // The shelf key, pressed here, comes by main: only this page holds the draft.
  const onCommand = useEffectEvent((command: CaptureCommand) => {
    // Its reply names the ask, so it is answered apart from the kinds that need nothing from the command.
    if (command.kind === "stashDraft") {
      api.stashDraft({
        draft: draft(),
        request: command.request,
        seq: view.seq,
      });

      return;
    }

    if (command.kind === "say") {
      setError(command.line);

      return;
    }

    if (command.kind === "unsay") {
      const { line } = command;

      setError((shown) => (shown === line ? null : shown));

      return;
    }

    // A Record, so a new kind fails typecheck until it is handled here.
    const handlers: Record<
      Exclude<CaptureCommand["kind"], "say" | "stashDraft" | "unsay">,
      () => void
    > = {
      attachFiles: () => {
        api.attachFiles({ draft: draft(), seq: view.seq });
      },
      description: () => {
        addField("description");
      },
      due: () => {
        addField("due");
      },
      newDrawing: () => {
        api.newDrawing({ draft: draft(), seq: view.seq });
      },
      newWindowLink: () => {
        api.newWindowLink({ draft: draft(), seq: view.seq });
      },
      openShelf: () => {
        api.openShelf({ draft: draft(), seq: view.seq });
      },
      steps: () => {
        addField("steps");
      },
      takeScreenshot: () => {
        takeScreenshot();
      },
    };

    handlers[command.kind]();
  });

  useEffect(() => api.on("command", onCommand), []);

  useEffect(() => {
    const onFocus = (): void => {
      fieldRef.current?.focus();
    };

    window.addEventListener("focus", onFocus);

    return () => {
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  useEffect(() => {
    const panel = panelRef.current;
    let observer: ResizeObserver | null = null;

    if (panel !== null) {
      const report = (): void => {
        const height = Math.ceil(panel.getBoundingClientRect().height);

        const total =
          height + CAPTURE_OUTER_PAD_Y + popupRoom(menuOpen, calendarOpen);

        const clamped = Math.min(
          Math.max(total, CAPTURE_MIN_FIT),
          CAPTURE_MAX_FIT
        );

        api.fitHeight(clamped);
      };

      report();

      observer = new ResizeObserver(report);
      observer.observe(panel);
    }

    return () => {
      observer?.disconnect();
    };
  }, [calendarOpen, menuOpen]);

  const handleFiles = async (files: readonly File[]): Promise<void> => {
    if (files.length === 0) {
      return;
    }

    const added = await addFiles(files);

    if (added !== null) {
      if (!added.ok) {
        setError("Couldn’t add files.");
      }

      return;
    }

    // Pictures wait beside the note, as a screenshot does, and are saved with it.
    const images = files.filter((file) => file.type.startsWith("image/"));

    const results = await Promise.all(
      images.map(async (file) => {
        const bytes = new Uint8Array(await file.arrayBuffer());

        return await api.pasteImage({ bytes, seq: view.seq });
      })
    );

    const pictures = results.flatMap((result) =>
      result.ok ? [result.attachment] : []
    );

    if (pictures.length > 0) {
      setAttachments((current) => [...current, ...pictures]);
      fieldRef.current?.focus();
    }

    const failed = results.find(
      (result) => !result.ok && result.message !== ""
    );

    if (failed !== undefined && !failed.ok) {
      setError(failed.message);
    }
  };

  const onDragOver = useEffectEvent((event: DragEvent) => {
    if (hasFiles(event)) {
      event.preventDefault();
    }
  });

  const onDrop = useEffectEvent((event: DragEvent) => {
    if (hasFiles(event)) {
      event.preventDefault();
      void handleFiles([...(event.dataTransfer?.files ?? [])]);
    }
  });

  const onPaste = useEffectEvent((event: ClipboardEvent) => {
    const files = [...(event.clipboardData?.files ?? [])];

    if (files.length > 0) {
      event.preventDefault();
      void handleFiles(files);
    }
  });

  useEffect(() => {
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("drop", onDrop);
    window.addEventListener("paste", onPaste);

    return () => {
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("drop", onDrop);
      window.removeEventListener("paste", onPaste);
    };
  }, []);

  const handleSubmit = async (markdown: string): Promise<void> => {
    if (submitting) {
      return;
    }

    setSubmitting(true);
    setError(null);

    let result: CaptureSubmitResult;

    try {
      result = await api.submit({
        ...details,
        attachments: attachments.map((attachment) => attachment.id),
        keepSelection,
        keepSource,
        section: noteSection,
        seq: view.seq,
        text: markdown,
        windows: keptWindows,
      });
    } catch {
      setSubmitting(false);

      return;
    }

    setSubmitting(false);

    if (!result.ok && result.message !== "") {
      setError(result.message);
    }
  };

  const dueKeys =
    view.shortcuts.due === null ? null : bindingText(view.shortcuts.due, isMac);

  const { prototype } = view;

  const placeholder = placeholderFor(
    selectionVisible,
    attachments.length + windows.length
  );

  const pasteImage = (): void => {
    void (async () => {
      const result = await api.pasteClipboardImage(view.seq);

      if (result.ok) {
        setAttachments((current) => [...current, result.attachment]);
        fieldRef.current?.focus();
      } else if (result.message !== "") {
        setError(result.message);
      }
    })();
  };

  const composerProps: QuickCaptureComposerProps = {
    defaultSectionId: view.activeSectionId,
    addActions: {
      attachFiles: () => {
        api.attachFiles({ draft: draft(), seq: view.seq });
      },
      newDrawing: () => {
        api.newDrawing({ draft: draft(), seq: view.seq });
      },
      newWindowLink: () => {
        api.newWindowLink({ draft: draft(), seq: view.seq });
      },
      newWindowLinkLabel: "Link Window…",
      pasteImage,
      details: {
        description: () => {
          addField("description");
        },
        due: () => {
          addField("due");
        },
        steps: () => {
          addField("steps");
        },
      },
      takeScreenshot,
    },
    ariaLabel: "Quick capture note",
    // A source or linked windows name a note saved without words.
    canSubmitEmpty: [
      selectionVisible,
      sourceChip.shown,
      windows.length > 0,
    ].some(Boolean),
    editorClassName: "max-h-60 min-h-10 overflow-y-auto py-1.25 pr-2.5 pl-1.5",
    fieldRef,
    // The note is empty here: the details clear next, and only then does Esc close. With pictures
    // or windows waiting it puts the draft aside instead, for the next open: a stray Esc can't lose them.
    onEscape: () => {
      if (detailsFilled) {
        fields.clear();
      } else if (attachments.length + windows.length === 0) {
        api.dismiss(view.seq);
      } else {
        api.putAside({ draft: draft(), seq: view.seq });
      }
    },
    attachments,
    onRemoveAttachment: (id) => {
      setAttachments((current) =>
        current.filter((attachment) => attachment.id !== id)
      );
    },
    onMenuOpenChange: setComposerMenuOpen,
    allowFeedback: true,
    noteSection,
    onNoteSectionChange: setNoteSection,
    onSubmit: (markdown) => {
      void handleSubmit(markdown);
    },
    onTextChange: (next) => {
      setText(next);

      if (error !== null) {
        setError(null);
      }
    },
    placeholder,
    sections: view.sections,
    shortcuts: view.shortcuts,
    submitting,
    text,
  };

  const underNote = (
    <>
      <LinkedWindows
        onDescription={(id, description) => {
          linkedWindows.describe(id, description);
        }}
        onRemove={(id) => {
          linkedWindows.remove(id);
          fieldRef.current?.focus();
        }}
        windows={windows}
      />

      <NoteStepsHint
        keepBullets={fields.keepBullets}
        note={text}
        onKeepBulletsChange={fields.handleKeepBulletsChange}
        room={noteStepRoom(fields.details.steps)}
      />

      <ComposerDetails
        {...fields.fieldProps}
        dueKeys={dueKeys}
        onFocusNote={() => {
          fieldRef.current?.focus();
        }}
      />
    </>
  );

  const dismissButton = (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          aria-label="Dismiss"
          onClick={() => {
            api.dismiss(view.seq);
          }}
          size="icon-xs"
          type="button"
          variant="ghost"
        >
          <HugeiconsIcon icon={Cancel01Icon} />
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        Dismiss
        <Kbd>Esc</Kbd>
      </TooltipContent>
    </Tooltip>
  );

  const onEscapeKey = (event: KeyboardEvent<HTMLDialogElement>): void => {
    if (event.defaultPrevented || menuOpen || event.key !== "Escape") {
      return;
    }

    event.preventDefault();

    const field = fieldRef.current?.element() ?? null;

    // Esc from a button or the Due chip goes back to the note, so it can't close a draft unseen.
    if (
      hasDraft &&
      !(event.target instanceof Node && field?.contains(event.target) === true)
    ) {
      fieldRef.current?.focus();
    } else {
      api.dismiss(view.seq);
    }
  };

  if (prototype !== undefined) {
    return (
      <PrototypeDialog
        composerProps={composerProps}
        corner={
          <>
            <OpenShelfButton
              onOpenShelf={() => {
                api.openShelf({ draft: draft(), seq: view.seq });
              }}
              toggleShelf={view.shortcuts.toggleShelf}
            />
            {dismissButton}
          </>
        }
        error={error}
        onEscapeKey={onEscapeKey}
        onRemoveSelection={() => {
          setKeepSelection(false);
          fieldRef.current?.focus();
        }}
        onSaveNow={() => {
          void handleSubmit(text);
        }}
        panelRef={panelRef}
        pills={<DetailPills onAdd={addField} open={fields.fieldProps} />}
        placeholder={placeholder}
        prototype={prototype}
        selection={selectionVisible ? view.selection : null}
        seq={view.seq}
        source={sourceChip}
      >
        {underNote}
      </PrototypeDialog>
    );
  }

  return (
    <dialog
      aria-label="Quick capture"
      className="bg-popover text-popover-foreground border-foreground/15 static m-0 flex w-full flex-col gap-2.5 rounded-xl border p-3 shadow-lg"
      onKeyDown={onEscapeKey}
      open
      ref={panelRef}
    >
      {selectionVisible && view.selection !== null ? (
        <div className="bg-muted/70 border-pin flex items-start gap-2 rounded-lg border-l-2 px-2.5 py-2">
          <div className="min-w-0 flex-1">
            <p className="line-clamp-3 text-sm leading-snug break-words">
              {view.selection.text}
            </p>
          </div>
          <Button
            aria-label="Remove captured text"
            className="shrink-0"
            onClick={() => {
              setKeepSelection(false);
              fieldRef.current?.focus();
            }}
            size="icon-xs"
            type="button"
            variant="ghost"
          >
            <HugeiconsIcon icon={Cancel01Icon} />
          </Button>
        </div>
      ) : null}

      <QuickCaptureComposer
        {...composerProps}
        autoFocus
        underField={sourceChip.chip}
        headerExtra={dismissButton}
        onOpenShelf={() => {
          api.openShelf({ draft: draft(), seq: view.seq });
        }}
      />

      {underNote}

      {error === null ? null : (
        <p className="text-destructive text-xs" role="alert">
          {error}
        </p>
      )}
    </dialog>
  );
};

export const CaptureApp = () => {
  const view = usePushedView(load, subscribe, null);

  return view === null ? null : (
    <main className="p-3">
      <CapturePanel key={view.seq} view={view} />
    </main>
  );
};
