import {
  Cancel01Icon,
  Download01Icon,
  PaintBrush01Icon,
  PinIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import type { NoteSection, ScreenshotView } from "@shared/contracts";
import type { TutorialAction, TutorialView } from "@shared/tutorial";
import { useEffect, useRef, useState } from "react";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { screenshotBridge } from "@/shared/bridge";
import { QuickCaptureComposer } from "@/shared/quick-capture-composer";
import { usePushedView } from "@/shared/use-pushed-view";
import type { MarkdownFieldHandle } from "@/shelf/markdown-field";
import { coach } from "@/tutorial/anchors";
import { PageHints } from "@/tutorial/hint-layer";

const api = screenshotBridge();

const tutorialSource = {
  load: async () => await api.getTutorial(),
  subscribe: (listener: (view: TutorialView) => void) =>
    api.on("tutorial", listener),
};

const actTutorial = (action: TutorialAction): void => {
  api.tutorial(action);
};

const load = async (): Promise<ScreenshotView | null> => await api.getView();

const subscribe = (listener: (view: ScreenshotView | null) => void) =>
  api.on("view", listener);

/** A round white button in a corner of the card, named on hover. */
const CornerButton = ({
  className,
  icon,
  label,
  onClick,
  pressed,
}: {
  readonly className: string;
  readonly icon: typeof Cancel01Icon;
  readonly label: string;
  readonly onClick: () => void;
  readonly pressed?: boolean;
}) => (
  <div className={cn("absolute", className)}>
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          aria-label={label}
          aria-pressed={pressed}
          onClick={onClick}
          size="icon-round"
          type="button"
          variant="overlay"
        >
          <HugeiconsIcon icon={icon} strokeWidth={pressed === true ? 2.5 : 2} />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  </div>
);

/**
 * A screenshot card beside the shelf, paired with an inline composer. On hover
 * or keyboard focus the picture dims behind its actions. Dragging it into
 * another app drops it as a file.
 */
const Card = ({ view }: { readonly view: ScreenshotView }) => {
  const { seq } = view;
  const [held, setHeld] = useState(false);
  const [text, setText] = useState("");
  // The section this screenshot goes to, picked with "#" or the section button; null for the default.
  const [noteSection, setNoteSection] = useState<NoteSection | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const fieldRef = useRef<MarkdownFieldHandle>(null);

  const typing = focused || menuOpen || text.trim() !== "";

  useEffect(() => {
    api.typing(typing);
  }, [typing]);

  // An open picker holds the card as a caption does: a newer screenshot must not close it.
  const captioned = menuOpen || text.trim() !== "";

  useEffect(() => {
    api.captioned(captioned);
  }, [captioned]);

  useEffect(() => {
    const onFocus = (): void => {
      fieldRef.current?.focus();
    };

    const onKeyDown = (event: globalThis.KeyboardEvent): void => {
      if (!event.defaultPrevented && !menuOpen && event.key === "Escape") {
        event.preventDefault();
        api.dismiss(seq);
      }
    };

    window.addEventListener("focus", onFocus);
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen, seq]);

  return (
    <main className="flex h-svh w-svw items-stretch gap-2.5 p-2">
      <section
        aria-label="Quick capture for screenshot"
        className="bg-popover text-popover-foreground border-foreground/15 flex min-w-0 flex-1 flex-col rounded-2xl border p-2.5 shadow-lg"
      >
        <QuickCaptureComposer
          defaultSectionId={view.activeSectionId}
          addActions={{
            attachFiles: () => {
              api.attachFiles(seq);
            },
            newDrawing: () => {
              api.newDrawing(seq);
            },
            newWindowLink: () => {
              api.newWindowLink(seq);
            },
          }}
          ariaLabel="Caption for screenshot"
          autoFocus
          canSubmitEmpty
          className="flex min-h-0 flex-1 flex-col"
          editorClassName="min-h-12 flex-1 overflow-y-auto py-1 pr-2 pl-1.5"
          fieldRef={fieldRef}
          onEscape={() => {
            api.dismiss(seq);
          }}
          onFocusChange={setFocused}
          onMenuOpenChange={(open) => {
            setMenuOpen(open);
            api.menuOpen(open);
          }}
          onOpenShelf={() => {
            api.openShelf(seq);
          }}
          noteSection={noteSection}
          onNoteSectionChange={setNoteSection}
          onSubmit={(markdown) => {
            api.addToShelf({
              note: markdown.trim(),
              section: noteSection,
              seq,
            });
          }}
          onTextChange={setText}
          placeholder="Add a thought or press ↩ to save…"
          sections={view.sections}
          shortcuts={view.shortcuts}
          text={text}
        />
      </section>

      <div
        className="group bg-muted ring-foreground/10 relative w-70 shrink-0 overflow-hidden rounded-2xl shadow-lg ring-1 ring-inset"
        {...coach("screenshot-card")}
      >
        <button
          aria-label="Drag the screenshot into another app"
          className="block h-full w-full cursor-grab active:cursor-grabbing"
          draggable
          onDragStart={(event) => {
            event.preventDefault();
            api.startDrag(seq);
          }}
          type="button"
        >
          <img
            alt="New screenshot"
            className="h-full w-full object-cover transition duration-200 group-focus-within:blur-xs group-hover:blur-xs"
            draggable={false}
            src={view.imageUrl}
          />
        </button>
        {/* The actions show while the pointer is on the card; between them the picture still drags. */}
        <div className="pointer-events-none absolute inset-0 bg-black/35 opacity-0 transition-opacity duration-200 group-focus-within:opacity-100 group-hover:opacity-100" />
        <div className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 group-focus-within:opacity-100 group-hover:opacity-100 [&_button]:pointer-events-auto">
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
            <Button
              onClick={() => {
                api.copy(seq);
              }}
              size="pill"
              type="button"
              variant="overlay"
            >
              Copy
            </Button>
            <Button
              onClick={() => {
                api.addToShelf({
                  note: text.trim(),
                  section: noteSection,
                  seq,
                });
              }}
              size="pill"
              type="button"
              variant="overlay"
            >
              Add to Shelf
            </Button>
          </div>
          <CornerButton
            className="top-2.5 left-2.5"
            icon={Cancel01Icon}
            label="Dismiss"
            onClick={() => {
              api.dismiss(seq);
            }}
          />
          <CornerButton
            className="top-2.5 right-2.5"
            icon={PinIcon}
            label={held ? "Kept on Screen" : "Keep on Screen"}
            onClick={() => {
              setHeld(true);
              api.hold(seq);
            }}
            pressed={held}
          />
          <CornerButton
            className="bottom-2.5 left-2.5"
            icon={PaintBrush01Icon}
            label="Annotate"
            onClick={() => {
              api.annotate({
                note: text.trim(),
                section: noteSection,
                seq,
              });
            }}
          />
          <CornerButton
            className="right-2.5 bottom-2.5"
            icon={Download01Icon}
            label="Save to Downloads"
            onClick={() => {
              api.saveToDownloads(seq);
            }}
          />
        </div>
      </div>
    </main>
  );
};

/** While the pointer is on the card, main keeps it on screen. */
const useHoverReport = (): void => {
  useEffect(() => {
    const page = document.documentElement;

    const enter = (): void => {
      api.hover(true);
    };

    const leave = (): void => {
      api.hover(false);
    };

    page.addEventListener("pointerenter", enter);
    page.addEventListener("pointerleave", leave);

    return () => {
      page.removeEventListener("pointerenter", enter);
      page.removeEventListener("pointerleave", leave);
    };
  }, []);
};

export const ScreenshotApp = () => {
  useHoverReport();

  const view = usePushedView(load, subscribe, null);

  return (
    <>
      {view === null ? null : <Card key={view.seq} view={view} />}
      <PageHints act={actTutorial} source={tutorialSource} />
    </>
  );
};
