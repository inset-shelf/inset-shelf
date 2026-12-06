import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import { noteStepRoom } from "@shared/capture-details";
import type {
  CaptureCommand,
  CaptureSubmitResult,
  CaptureView,
  ComposerAttachment,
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
import { NoteStepsHint } from "@/shared/note-steps-hint";
import { isMac } from "@/shared/platform";
import { QuickCaptureComposer } from "@/shared/quick-capture-composer";
import type { CaptureMenuItem } from "@/shared/quick-capture-composer";
import { useComposerDetails } from "@/shared/use-composer-details";
import { usePushedView } from "@/shared/use-pushed-view";
import type { MarkdownFieldHandle } from "@/shelf/markdown-field";

import { LinkedWindows, useLinkedWindows } from "./capture-context";

const api = captureBridge();

const CAPTURE_OUTER_PAD_Y = 24;

// Room under the panel for the Add menu (up to twelve entries in three groups), and for Pick a date…'s calendar.
const CAPTURE_MENU_ROOM = 400;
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
    : "Write a note, or # for a section…";
};

/** The selected words the header quotes, while they are kept. */
const quoteOf = (view: CaptureView, kept: boolean): string | null =>
  kept && view.selection !== null ? view.selection.text : null;

/**
 * The Add menu's "This capture" group: leave out (or put back) the source and the selected words,
 * and Open in Shelf. Words and source saved already stay as they are.
 */
const captureMenu = ({
  editing,
  onOpenShelf,
  selection,
  source,
  toggleShelf,
}: {
  readonly editing: boolean;
  readonly onOpenShelf: () => void;
  readonly selection: {
    readonly captured: boolean;
    readonly kept: boolean;
    readonly toggle: () => void;
  };
  readonly source: ReturnType<typeof useCaptureSource>;
  readonly toggleShelf: string | null;
}): readonly CaptureMenuItem[] => {
  const items: CaptureMenuItem[] = [];

  if (!editing && source.known) {
    items.push({
      label: source.keep ? "Leave Out Source" : "Put Back Source",
      onSelect: source.toggle,
    });
  }

  if (!editing && selection.captured) {
    items.push({
      label: selection.kept
        ? "Leave Out Selected Text"
        : "Put Back Selected Text",
      onSelect: selection.toggle,
    });
  }

  items.push({
    label: "Open in Shelf",
    onSelect: onOpenShelf,
    shortcut: toggleShelf,
  });

  return items;
};

/** Closes Quick Capture, as Esc does: the panel's only control without words, and the one everyone knows. */
const CloseButton = ({ onClose }: { readonly onClose: () => void }) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <Button
        aria-label="Close"
        className="-mt-0.5 -mr-1 shrink-0"
        onClick={onClose}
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
);

/**
 * What is being captured, as plain content: the selected words under a thin rule, and where they
 * came from. Opened on a saved item, it names where that item went and the words read as the subject.
 */
const CapturedHeader = ({
  editing,
  onClose,
  selection,
  source,
}: {
  readonly editing: string | undefined;
  readonly onClose: () => void;
  readonly selection: string | null;
  readonly source: string | null;
}) => {
  const empty = editing === undefined && selection === null && source === null;

  return (
    <div className="flex min-w-0 items-start gap-2">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {editing === undefined ? null : (
          <p className="text-muted-foreground text-xs font-medium">{editing}</p>
        )}
        {selection === null ? null : (
          <blockquote
            className={cn(
              "border-foreground/20 line-clamp-4 border-l-2 pl-2.5 text-sm leading-snug break-words",
              editing !== undefined && "font-medium"
            )}
          >
            {selection}
          </blockquote>
        )}
        {source === null ? null : <SourceLine label={source} />}
        {empty ? (
          <p className="text-muted-foreground text-xs font-medium">
            Quick Capture
          </p>
        ) : null}
      </div>
      <CloseButton onClose={onClose} />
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

  // Where the note came from, with or without a selection.
  const source = useCaptureSource({
    keepAtFirst: view.draft?.keepSource ?? true,
    selection: view.selection,
    source: view.source,
  });

  const keepSource = source.keep;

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

  const captureItems = captureMenu({
    editing: view.editing !== undefined,
    onOpenShelf: () => {
      api.openShelf({ draft: draft(), seq: view.seq });
    },
    selection: {
      captured: view.selection !== null,
      kept: keepSelection,
      toggle: () => {
        setKeepSelection((kept) => !kept);
      },
    },
    source,
    toggleShelf: view.shortcuts.toggleShelf,
  });

  return (
    <dialog
      aria-label="Quick capture"
      className="bg-popover text-popover-foreground border-foreground/15 static m-0 flex w-full flex-col gap-3 rounded-xl border p-3 shadow-lg"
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
      <CapturedHeader
        editing={view.editing}
        onClose={() => {
          api.dismiss(view.seq);
        }}
        selection={quoteOf(view, selectionVisible)}
        source={source.shown ? source.label : null}
      />

      <QuickCaptureComposer
        defaultSectionId={view.activeSectionId}
        addActions={{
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
          pasteImage,
          takeScreenshot,
        }}
        ariaLabel="Quick capture note"
        autoFocus
        captureItems={captureItems}
        // A source or linked windows name a note saved without words.
        canSubmitEmpty={[
          selectionVisible,
          source.shown,
          windows.length > 0,
        ].some(Boolean)}
        editorClassName="max-h-60 min-h-10 overflow-y-auto py-1.25 pr-2.5 pl-2.5"
        fieldRef={fieldRef}
        layout="capture"
        // The note is empty here: the details clear next, and only then does Esc close. With pictures
        // or windows waiting it puts the draft aside instead, for the next open: a stray Esc can't lose them.
        onEscape={() => {
          if (detailsFilled) {
            fields.clear();
          } else if (attachments.length + windows.length === 0) {
            api.dismiss(view.seq);
          } else {
            api.putAside({ draft: draft(), seq: view.seq });
          }
        }}
        attachments={attachments}
        onRemoveAttachment={(id) => {
          setAttachments((current) =>
            current.filter((attachment) => attachment.id !== id)
          );
        }}
        onMenuOpenChange={setComposerMenuOpen}
        allowFeedback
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
        placeholder={placeholderFor(
          view,
          selectionVisible,
          attachments.length + windows.length
        )}
        sections={view.sections}
        shortcuts={view.shortcuts}
        submitting={submitting}
        text={text}
      >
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
          labelled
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
