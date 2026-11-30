import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import type { CaptureSubmitResult, CaptureView } from "@shared/contracts";
import { sourceLabel } from "@shared/web-source";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { addFiles, captureBridge } from "@/shared/bridge";
import { QuickCaptureComposer } from "@/shared/quick-capture-composer";
import { usePushedView } from "@/shared/use-pushed-view";
import type { MarkdownFieldHandle } from "@/shelf/markdown-field";

const api = captureBridge();

const CAPTURE_OUTER_PAD_Y = 24;
const CAPTURE_MENU_ROOM = 140;
const CAPTURE_MIN_FIT = 80;
const CAPTURE_MAX_FIT = 700;

const load = async (): Promise<CaptureView | null> => await api.getView();

const subscribe = (listener: (view: CaptureView | null) => void) =>
  api.on("view", listener);

const hasFiles = (event: DragEvent): boolean =>
  event.dataTransfer?.types.includes("Files") === true;

const CapturePanel = ({ view }: { readonly view: CaptureView }) => {
  const [text, setText] = useState("");
  const [keepSelection, setKeepSelection] = useState(view.selection !== null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const panelRef = useRef<HTMLDialogElement>(null);
  const fieldRef = useRef<MarkdownFieldHandle>(null);

  const hasDraft = text.trim() !== "";

  useEffect(() => {
    api.setHasDraft(hasDraft);
  }, [hasDraft]);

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
          height + CAPTURE_OUTER_PAD_Y + (menuOpen ? CAPTURE_MENU_ROOM : 0);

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
  }, [menuOpen]);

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

    const results = await Promise.all(
      images.map(async (file) => {
        const bytes = new Uint8Array(await file.arrayBuffer());

        return await api.pasteImage({
          bytes,
          note: text.trim(),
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
        keepSelection,
        sectionId: view.activeSectionId,
        seq: view.seq,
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
        if (!event.defaultPrevented && !menuOpen && event.key === "Escape") {
          event.preventDefault();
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
            api.attachFiles(view.seq);
          },
          newDrawing: () => {
            api.newDrawing(view.seq);
          },
          newWindowLink: () => {
            api.newWindowLink(view.seq);
          },
        }}
        allowSectionCommand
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
            <TooltipContent>Dismiss</TooltipContent>
          </Tooltip>
        }
        onEscape={() => {
          api.dismiss(view.seq);
        }}
        onMenuOpenChange={(open) => {
          setMenuOpen(open);
          api.menuOpen(open);
        }}
        onOpenShelf={() => {
          api.openShelf(view.seq);
        }}
        onSelectSection={(id) => {
          api.selectSection(id);
        }}
        onSubmit={(markdown) => {
          void handleSubmit(markdown);
        }}
        onTextChange={(next) => {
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
