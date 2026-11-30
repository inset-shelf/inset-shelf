import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { hasDetails } from "@shared/capture-details";
import type {
  CaptureCommand,
  CaptureSubmitResult,
  CaptureView,
  DetailField,
} from "@shared/contracts";
import { bindingText } from "@shared/keybindings";
import { sectionTag, TEXT_MAX } from "@shared/shelf";
import type { SectionId } from "@shared/shelf";
import { sourceLabel } from "@shared/web-source";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import { Kbd } from "@/components/ui/kbd";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { addFiles, captureBridge } from "@/shared/bridge";
import { isMac } from "@/shared/platform";
import { QuickCaptureComposer } from "@/shared/quick-capture-composer";
import { usePushedView } from "@/shared/use-pushed-view";
import type { MarkdownFieldHandle } from "@/shelf/markdown-field";

import { CaptureDetails } from "./capture-details";
import type { CaptureDue, CaptureStep, FocusRequest } from "./capture-details";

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

/** The fields a put-aside draft comes back with; null for each it did not hold. */
interface SeededDetails {
  readonly description: string | null;
  readonly steps: readonly CaptureStep[] | null;
  readonly due: CaptureDue | null;
}

const seedDetails = (view: CaptureView): SeededDetails => {
  const { description, due, steps } = view.draft?.details ?? {};

  return {
    description: description ?? null,
    due: due === undefined || due === null ? null : { value: due },
    steps:
      steps === undefined || steps.length === 0
        ? null
        : steps.map((text) => ({ id: crypto.randomUUID(), text })),
  };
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
  // Counts the user's own edits, so a save that finishes later can tell the note was left alone.
  const edits = useRef(0);
  const [keepSelection, setKeepSelection] = useState(view.selection !== null);
  const [composerMenuOpen, setComposerMenuOpen] = useState(false);
  const [dueMenuOpen, setDueMenuOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);

  const [description, setDescription] = useState(
    () => seedDetails(view).description
  );

  const [steps, setSteps] = useState(() => seedDetails(view).steps);
  const [due, setDue] = useState(() => seedDetails(view).due);
  const [request, setRequest] = useState<FocusRequest | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(view.error ?? null);
  const panelRef = useRef<HTMLDialogElement>(null);
  const fieldRef = useRef<MarkdownFieldHandle>(null);

  const menuOpen = composerMenuOpen || dueMenuOpen || calendarOpen;

  const details = {
    description: description ?? undefined,
    due: due?.value,
    steps: steps?.map((step) => step.text),
  };

  const detailsFilled = hasDetails(details);
  const hasDraft = text.trim() !== "" || detailsFilled;

  // What main keeps aside when an action hides the window, to put back on its next open.
  const draft = () => ({
    details: detailsFilled ? details : null,
    keepSelection,
    text: text.slice(0, TEXT_MAX),
  });

  const clearDetails = (): void => {
    setDescription(null);
    setSteps(null);
    setDue(null);
  };

  // Adds the field, or goes to it when it is there; the details act on the request once rendered.
  const addField = (field: DetailField): void => {
    if (field === "description") {
      setDescription((current) => current ?? "");
    } else if (field === "steps") {
      setSteps((current) => current ?? [{ id: crypto.randomUUID(), text: "" }]);
    } else {
      setDue((current) => current ?? { value: null });
      setDueMenuOpen(true);
    }

    setRequest((current) => ({ field, n: (current?.n ?? 0) + 1 }));
  };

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
        // A trailing #tag names the section, as it does on submit.
        const found = sectionTag(text.trim(), view.sections);

        const result = await api.takeScreenshot({
          draft: draft(),
          note: (found?.text ?? text.trim()).slice(0, TEXT_MAX),
          sectionId: found?.sectionId ?? view.activeSectionId,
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
        sectionId: view.activeSectionId,
        seq: view.seq,
      });

      return;
    }

    // A Record, so a new kind fails typecheck until it is handled here.
    const handlers: Record<
      Exclude<CaptureCommand["kind"], "stashDraft">,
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

    const images = files.filter((file) => file.type.startsWith("image/"));
    const sentNote = text.trim();
    const editsAtSend = edits.current;

    const results = await Promise.all(
      images.map(async (file) => {
        const bytes = new Uint8Array(await file.arrayBuffer());

        return await api.pasteImage({
          bytes,
          note: sentNote,
          sectionId: view.activeSectionId,
          seq: view.seq,
        });
      })
    );

    const failed = results.find(
      (result) => !result.ok && result.message !== ""
    );

    if (failed !== undefined && !failed.ok) {
      setError(failed.message);
    } else if (results.length > 0 && edits.current === editsAtSend) {
      // The note is now the picture's caption; words typed while it saved stay.
      setText("");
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

  const handleSubmit = async (
    markdown: string,
    sectionId?: SectionId
  ): Promise<void> => {
    if (submitting) {
      return;
    }

    setSubmitting(true);
    setError(null);

    let result: CaptureSubmitResult;

    try {
      result = await api.submit({
        // Only a save carries the details: a screenshot or the shelf takes the note alone.
        description: description ?? undefined,
        due: due?.value,
        keepSelection,
        sectionId: sectionId ?? view.activeSectionId,
        seq: view.seq,
        steps: steps?.map((step) => step.text),
        text: markdown,
      });
    } catch {
      setSubmitting(false);

      return;
    }

    setSubmitting(false);

    if (result.ok) {
      if (result.keepOpen === true) {
        setText("");
        fieldRef.current?.focus();
      }
    } else if (result.message !== "") {
      setError(result.message);
    }
  };

  const dueKeys =
    view.shortcuts.due === null ? null : bindingText(view.shortcuts.due, isMac);

  const selectionVisible = view.selection !== null && keepSelection;

  const source =
    view.selection === null || view.selection.context === null
      ? ""
      : sourceLabel(view.selection.context).label;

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
      {selectionVisible && view.selection !== null ? (
        <div className="bg-muted/70 border-pin flex items-start gap-2 rounded-lg border-l-2 px-2.5 py-2">
          <div className="min-w-0 flex-1">
            <p className="line-clamp-3 text-sm leading-snug break-words">
              {view.selection.text}
            </p>
            {source === "" ? null : (
              <p className="text-muted-foreground mt-0.5 truncate text-xs">
                {source}
              </p>
            )}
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
        activeSectionId={view.activeSectionId}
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
        }}
        allowSectionCommand
        typedSectionCommand={!selectionVisible}
        ariaLabel="Quick capture note"
        autoFocus
        canSubmitEmpty={selectionVisible}
        editorClassName="max-h-60 min-h-10 overflow-y-auto py-1.25 pr-2.5 pl-1.5"
        fieldRef={fieldRef}
        headerExtra={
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
        }
        onCreateSection={(name) => {
          api.createSection({ name });
        }}
        // The note is empty here: the details clear next, and only then does Esc close.
        onEscape={() => {
          if (detailsFilled) {
            clearDetails();
          } else {
            api.dismiss(view.seq);
          }
        }}
        onMenuOpenChange={setComposerMenuOpen}
        onOpenShelf={() => {
          api.openShelf({ draft: draft(), seq: view.seq });
        }}
        onSelectSection={(id) => {
          api.selectSection(id);
        }}
        onSubmit={(markdown, sectionId) => {
          void handleSubmit(markdown, sectionId);
        }}
        onTextChange={(next) => {
          edits.current += 1;
          setText(next);

          if (error !== null) {
            setError(null);
          }
        }}
        placeholder={
          selectionVisible
            ? "Add a note or press ↩ to save…"
            : "Jot down a thought, or # Section…"
        }
        sections={view.sections}
        shortcuts={view.shortcuts}
        submitting={submitting}
        text={text}
      />

      <CaptureDetails
        description={description}
        due={due}
        dueKeys={dueKeys}
        onDescriptionChange={setDescription}
        onDueChange={setDue}
        onFocusNote={() => {
          fieldRef.current?.focus();
        }}
        dueMenuOpen={dueMenuOpen}
        onCalendarOpenChange={setCalendarOpen}
        onDueMenuOpenChange={setDueMenuOpen}
        onStepsChange={setSteps}
        request={request}
        steps={steps}
      />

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
