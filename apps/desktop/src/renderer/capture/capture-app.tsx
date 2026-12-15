import {
  Cancel01Icon,
  CheckmarkCircle02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import { noteStepRoom } from "@shared/capture-details";
import type {
  CaptureCommand,
  CaptureSubmitResult,
  CaptureView,
  ComposerAttachment,
  ComposerFile,
  NoteSection,
} from "@shared/contracts";
import { bindingText } from "@shared/keybindings";
import { TEXT_MAX } from "@shared/shelf";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import { Kbd } from "@/components/ui/kbd";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { addFiles, captureBridge } from "@/shared/bridge";
import { SourceLine, useCaptureSource } from "@/shared/capture-source";
import { ComposerDetails } from "@/shared/composer-details";
import { DetailButtons, LeaveOutToggle } from "@/shared/detail-buttons";
import { NoteStepsHint } from "@/shared/note-steps-hint";
import { isMac } from "@/shared/platform";
import { QuickCaptureComposer } from "@/shared/quick-capture-composer";
import { useComposerDetails } from "@/shared/use-composer-details";
import { usePushedView } from "@/shared/use-pushed-view";
import type { MarkdownFieldHandle } from "@/shelf/markdown-field";

import { useLinkedWindows } from "./capture-context";

const api = captureBridge();

const CAPTURE_OUTER_PAD_Y = 24;

// Room under the panel for the "+" menu (up to eleven entries and a group's label), and for Pick a date…'s calendar.
const CAPTURE_MENU_ROOM = 380;
const CAPTURE_CALENDAR_ROOM = 330;
const CAPTURE_MIN_FIT = 80;
const CAPTURE_MAX_FIT = 700;

const load = async (): Promise<CaptureView | null> => await api.getView();

const subscribe = (listener: (view: CaptureView | null) => void) =>
  api.on("view", listener);

const hasFiles = (event: DragEvent): boolean =>
  event.dataTransfer?.types.includes("Files") === true;

/** With a selection, pictures or windows, Save works with no words; otherwise the field invites a note. */
const placeholderFor = (
  view: CaptureView,
  selectionVisible: boolean,
  waiting: number
): string => {
  if (view.editing !== undefined) {
    return "Add a note to it…";
  }

  return selectionVisible || waiting > 0
    ? "Add a note…"
    : "Jot down a thought, or #section…";
};

/** Where the capture came from, while it is still being read: a quiet placeholder the source line takes over. */
const SourceReading = () => (
  <output
    aria-busy
    className="animate-appear-late flex min-w-0 items-center gap-1 text-xs"
  >
    <span className="sr-only">Reading where this came from…</span>
    <span className="bg-muted size-3 shrink-0 rounded-sm motion-safe:animate-pulse" />
    <span className="bg-muted h-2.5 w-28 rounded-sm motion-safe:animate-pulse" />
  </output>
);

/**
 * What is being captured, between the panel's header and the note: the item the capture keys
 * saved, when they opened it again; the selected words, quoted as the shelf quotes; and where they
 * came from, as a row on the shelf says it. The words and the source each leave out, and come back,
 * from their own line; left out, they stay there struck through. Opened on a saved item, its words
 * and source stay as they are, so neither offers it.
 */
const Captured = ({
  editing,
  loading,
  selection,
  source,
}: {
  readonly editing: string | undefined;
  /** The window it opened from is still being read for its page or file. */
  readonly loading: boolean;
  readonly selection: {
    readonly text: string | null;
    readonly kept: boolean;
    readonly toggle: () => void;
  };
  readonly source: ReturnType<typeof useCaptureSource>;
}) => {
  const choose = editing === undefined;
  const quote = selection.text;
  const from = source.known ? source.from : null;

  return editing === undefined &&
    quote === null &&
    from === null &&
    !loading ? null : (
    <div className="flex min-w-0 flex-col gap-1">
      {editing === undefined ? null : (
        <p className="text-muted-foreground flex items-center gap-1 text-xs font-medium">
          <HugeiconsIcon
            className="shrink-0"
            icon={CheckmarkCircle02Icon}
            size={12}
          />
          {editing}
        </p>
      )}
      {quote === null ? null : (
        <div className="flex min-w-0 items-start gap-1">
          {/* The shelf's quote (markdown.tsx), in the note's own colour: the words are what is captured. */}
          <blockquote
            className={cn(
              "border-foreground/20 line-clamp-3 min-w-0 flex-1 border-l-2 pl-2 text-sm leading-snug break-words",
              !selection.kept && "text-muted-foreground line-through"
            )}
          >
            {quote}
          </blockquote>
          {choose ? (
            <LeaveOutToggle
              kept={selection.kept}
              onToggle={() => {
                selection.toggle();
              }}
              what="selected text"
            />
          ) : null}
        </div>
      )}
      {from === null && loading ? <SourceReading /> : null}
      {from === null ? null : (
        <div
          aria-busy={loading}
          className={cn(
            "flex min-w-0 items-center gap-1",
            // Still being read: the line breathes quietly until its page or file is in, from when the wait is long enough to notice.
            loading && "motion-safe:animate-pulse-late"
          )}
        >
          {source.keep ? (
            <SourceLine context={from} />
          ) : (
            <p className="text-muted-foreground min-w-0 truncate text-xs line-through">
              {source.label}
            </p>
          )}
          {choose ? (
            <LeaveOutToggle
              kept={source.keep}
              onToggle={() => {
                source.toggle();
              }}
              what="source"
            />
          ) : null}
        </div>
      )}
    </div>
  );
};

/** Room under the panel for whatever popup is open. */
const popupRoom = (menuOpen: boolean, calendarOpen: boolean): number => {
  if (calendarOpen) {
    return CAPTURE_CALENDAR_ROOM;
  }

  return menuOpen ? CAPTURE_MENU_ROOM : 0;
};

/** The files a draft put aside comes back with. */
const initialFiles = (view: CaptureView): readonly ComposerFile[] =>
  view.draft?.files ?? [];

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

  // Files picked with Attach Files, attached to the note once it is saved.
  const [picked, setPicked] = useState<readonly ComposerFile[]>(() =>
    initialFiles(view)
  );

  const fields = useComposerDetails(view.draft?.details);
  const { addField, calendarOpen, details, dueMenuOpen } = fields;
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(view.error ?? null);
  const panelRef = useRef<HTMLDialogElement>(null);
  const fieldRef = useRef<MarkdownFieldHandle>(null);

  const selectionVisible = view.selection !== null && keepSelection;

  // Where the note came from, with or without a selection.
  const source = useCaptureSource({
    keepAtFirst: view.draft?.keepSource ?? true,
    selection: view.selection,
    source: view.source,
  });

  const keepSource = source.keep;

  const menuOpen = composerMenuOpen || dueMenuOpen || calendarOpen;

  const detailsFilled = fields.filled;
  // What waits beside the note, saved with it: pictures, files and windows.
  const waitingCount = attachments.length + picked.length + windows.length;

  const hasDraft = [
    text.trim() !== "",
    detailsFilled,
    attachments.length > 0,
    picked.length > 0,
    windows.length > 0,
  ].some(Boolean);

  // What main keeps aside when an action hides the window, to put back on its next open.
  const draft = () => ({
    attachments: attachments.map((attachment) => attachment.id),
    // Keeping bullets as note text goes with the words, though it fills no field.
    details: detailsFilled || details.keepBullets === true ? details : null,
    files: picked.map((file) => file.id),
    keepSelection,
    keepSource,
    section: noteSection,
    text: text.slice(0, TEXT_MAX),
    windows: keptWindows,
  });

  useEffect(() => {
    api.setHasDraft(hasDraft);
  }, [hasDraft]);

  const removePicture = (id: string): void => {
    setAttachments((current) =>
      current.filter((attachment) => attachment.id !== id)
    );
  };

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

  // What arrived for this note while it shows: a screenshot, a drawing or files join it, and the keyboard comes back to the note.
  const joinWaiting = ({
    attachments: pictures,
    files: arrived,
    text: typed,
  }: Extract<CaptureCommand, { readonly kind: "join" }>): void => {
    setAttachments((current) => [...current, ...pictures]);
    setPicked((current) => [...current, ...arrived]);

    if (typed !== "") {
      setText((current) => `${current}${typed}`);
    }

    fieldRef.current?.focus();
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

    if (command.kind === "join") {
      joinWaiting(command);

      return;
    }

    if (command.kind === "unsay") {
      const { line } = command;

      setError((shown) => (shown === line ? null : shown));

      return;
    }

    // A Record, so a new kind fails typecheck until it is handled here.
    const handlers: Record<
      Exclude<CaptureCommand["kind"], "join" | "say" | "stashDraft" | "unsay">,
      () => void
    > = {
      attachFiles: () => {
        api.attachFiles({ draft: draft(), seq: view.seq });
      },
      description: () => {
        if (selectionVisible) {
          fieldRef.current?.focus();
        } else {
          addField("description");
        }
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
        files: picked.map((file) => file.id),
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

  return (
    <dialog
      aria-label="Quick capture"
      className="bg-popover text-popover-foreground border-foreground/15 static m-0 flex w-full flex-col gap-2.5 rounded-xl border p-3 shadow-lg"
      onKeyDown={(event) => {
        if (event.defaultPrevented || menuOpen || event.key !== "Escape") {
          return;
        }

        event.preventDefault();

        const field = fieldRef.current?.element() ?? null;

        // Esc from a button or the Due chip goes back to the note, so it can't close a draft unseen.
        if (
          hasDraft &&
          !(
            event.target instanceof Node &&
            field?.contains(event.target) === true
          )
        ) {
          fieldRef.current?.focus();
        } else {
          api.dismiss(view.seq);
        }
      }}
      open
      ref={panelRef}
    >
      <QuickCaptureComposer
        defaultSectionId={view.activeSectionId}
        ariaLabel="Quick capture note"
        autoFocus
        // A source or linked windows name a note saved without words.
        canSubmitEmpty={[
          attachments.length > 0,
          picked.length > 0,
          selectionVisible,
          source.shown,
          windows.length > 0,
        ].some(Boolean)}
        aboveField={
          <Captured
            editing={view.editing}
            selection={{
              kept: keepSelection,
              text: view.selection?.text ?? null,
              toggle: () => {
                if (
                  !keepSelection &&
                  fields.fieldProps.description?.trim() === ""
                ) {
                  fields.fieldProps.onDescriptionChange(null);
                }

                setKeepSelection((kept) => !kept);
              },
            }}
            loading={view.sourceLoading === true}
            source={source}
          />
        }
        // No "+": the row on Save's line adds all it would.
        footerStart={
          <DetailButtons
            noteIsDescription={selectionVisible}
            onAdd={addField}
            onAttach={() => {
              api.attachFiles({ draft: draft(), seq: view.seq });
            }}
            onDraw={() => {
              api.newDrawing({ draft: draft(), seq: view.seq });
            }}
            onLink={() => {
              api.newWindowLink({ draft: draft(), seq: view.seq });
            }}
            onScreenshot={takeScreenshot}
            shortcuts={view.shortcuts}
          />
        }
        // One line at rest, as the shelf's note field, growing as you type.
        editorClassName="max-h-60 overflow-y-auto"
        fieldRef={fieldRef}
        headerExtra={
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                aria-label="Close"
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
              Close
              <Kbd>Esc</Kbd>
            </TooltipContent>
          </Tooltip>
        }
        // The note is empty here: the details clear next, and only then does Esc close. With pictures
        // or windows waiting it puts the draft aside instead, for the next open: a stray Esc can't lose them.
        onEscape={() => {
          if (detailsFilled) {
            fields.clear();
          } else if (waitingCount === 0) {
            api.dismiss(view.seq);
          } else {
            api.putAside({ draft: draft(), seq: view.seq });
          }
        }}
        onMenuOpenChange={setComposerMenuOpen}
        onOpenShelf={() => {
          api.openShelf({ draft: draft(), seq: view.seq });
        }}
        // Everything waiting with the note, in one row inside its field: pictures, then files and windows.
        attachments={attachments}
        onRemoveAttachment={removePicture}
        strip={{
          files: picked,
          onDescribeWindow: (id, description) => {
            linkedWindows.describe(id, description);
          },
          onRemoveFile: (id) => {
            setPicked((current) => current.filter((file) => file.id !== id));
            fieldRef.current?.focus();
          },
          onRemoveWindow: (id) => {
            linkedWindows.remove(id);
            fieldRef.current?.focus();
          },
          pictures: {
            onCopy: (id) => {
              api.copyPicture({ id, seq: view.seq });
            },
            onDrag: (id) => {
              api.dragPicture({ id, seq: view.seq });
            },
            onOpen: (id) => {
              api.editPicture({ draft: draft(), id, seq: view.seq });
            },
          },
          windows,
        }}
        noteSection={noteSection}
        onNoteSectionChange={setNoteSection}
        onSubmit={(markdown) => {
          void handleSubmit(markdown);
        }}
        onTextChange={(next) => {
          setText(next);

          if (error !== null) {
            setError(null);
          }
        }}
        placeholder={placeholderFor(view, selectionVisible, waitingCount)}
        sections={view.sections}
        shortcuts={view.shortcuts}
        submitting={submitting}
        text={text}
      >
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
      </QuickCaptureComposer>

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
