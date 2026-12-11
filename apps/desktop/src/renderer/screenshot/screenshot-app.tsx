import { MoreHorizontalIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import type { ScreenshotView, ShotPlaced } from "@shared/contracts";
import type { ItemId } from "@shared/shelf";
import type { TutorialAction, TutorialView } from "@shared/tutorial";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Kbd } from "@/components/ui/kbd";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { screenshotBridge } from "@/shared/bridge";
import { tooltipText } from "@/shared/clamp";
import { usePushedView } from "@/shared/use-pushed-view";
import { coach } from "@/tutorial/anchors";
import { PageHints } from "@/tutorial/hint-layer";

import { cardAdds, PILL_LABEL } from "./card-adds";
import { fitName } from "./fit-name";
import { KeysCaption, VariantActions } from "./preview-variants";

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

/** The preview's Copy key, which the app menu's Copy reaches it with. */
const COPY_KEYS = "CommandOrControl+C";

/**
 * The preview's ⋯, in its top-right corner: everything but Add to Shelf and Add a Note. Annotate is
 * off, saying why, while Retry is the only add; Keep on Screen reads Kept on Screen once pressed.
 */
const MoreMenu = ({
  annotateOff,
  held,
  onAnnotate,
  onCopy,
  onDismiss,
  onHold,
  onOpenChange,
  onSaveToDownloads,
  addEntry,
}: {
  /** C: Add to Shelf has no button over the picture, so it leads the menu. */
  readonly addEntry?: { readonly label: string; readonly onAdd: () => void };
  readonly onOpenChange: (open: boolean) => void;
  readonly annotateOff: string | undefined;
  readonly held: boolean;
  readonly onAnnotate: () => void;
  readonly onCopy: () => void;
  readonly onDismiss: () => void;
  readonly onHold: () => void;
  readonly onSaveToDownloads: () => void;
}) => (
  <DropdownMenu modal={false} onOpenChange={onOpenChange}>
    <Tooltip>
      <TooltipTrigger asChild>
        <DropdownMenuTrigger asChild>
          <Button aria-label="More" size="icon-round" variant="overlay">
            <HugeiconsIcon icon={MoreHorizontalIcon} strokeWidth={2} />
          </Button>
        </DropdownMenuTrigger>
      </TooltipTrigger>
      <TooltipContent>More</TooltipContent>
    </Tooltip>
    {/* Beside the ⋯, from the card's top: the window is little taller than the card, and below the ⋯ the last entry wouldn't fit. */}
    <DropdownMenuContent align="start" className="min-w-48" side="left">
      {addEntry === undefined ? null : (
        <>
          <DropdownMenuItem
            onSelect={() => {
              addEntry.onAdd();
            }}
          >
            {addEntry.label}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
        </>
      )}
      <DropdownMenuItem
        disabled={annotateOff !== undefined}
        onSelect={onAnnotate}
      >
        {/* Off, it says where to annotate instead, under its name. */}
        <span className="flex flex-col">
          Annotate
          {annotateOff === undefined ? null : (
            <span className="text-muted-foreground text-xs">{annotateOff}</span>
          )}
        </span>
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={onCopy} shortcut={COPY_KEYS}>
        Copy
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={onSaveToDownloads}>
        Save to Downloads
      </DropdownMenuItem>
      <DropdownMenuItem disabled={held} onSelect={onHold}>
        {held ? "Kept on Screen" : "Keep on Screen"}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem hint="Esc" onSelect={onDismiss}>
        Dismiss
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);

/** Shows with the card's other actions: while the pointer or the keyboard is on the card, and while a failed save keeps it open. */
const REVEAL =
  "opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-has-[:focus-visible]:opacity-100 group-data-[failed]:opacity-100";

/** Every label a button can read, drawn in one place so its size never changes; only `shown` can be seen. */
const Steady = ({
  labels,
  shown,
}: {
  readonly labels: readonly string[];
  readonly shown: string;
}) => (
  <span className="grid">
    {labels.map((label) => (
      <span
        className={cn(
          "col-start-1 row-start-1",
          label !== shown && "invisible"
        )}
        key={label}
      >
        {label}
      </span>
    ))}
  </span>
);

const PILL_LABELS = Object.values(PILL_LABEL);

/** Why Annotate is off while Retry is the only add: it would add the screenshot to the shelf, and the shelf holds it on its item. Its tile there opens to annotate, saved or not. The dimmed button says where on hover; the failure message says it for the keyboard (ON_SHELF). */
const ANNOTATE_OFF = "Annotate it in its item’s details";

/** “Name”, cut inside the quotes so the closing one always shows, right after the ellipsis (fit-name.ts). */
const Quoted = ({
  lead,
  name,
}: {
  readonly lead: string;
  readonly name: string;
}) => {
  const line = useRef<HTMLSpanElement>(null);
  const whole = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(name);

  useLayoutEffect(() => {
    const range = document.createRange();

    const fit = (): void => {
      const row = line.current;
      const text = whole.current?.firstChild;

      if (row === null || !(text instanceof Text)) {
        return;
      }

      const width = (from: number, to: number): number => {
        range.setStart(text, from);
        range.setEnd(text, to);

        return range.getBoundingClientRect().width;
      };

      // The line's width, less the lead and the quotes that share it with the name.
      let room = row.clientWidth;

      for (const part of row.children) {
        if (!part.contains(text)) {
          room -= part.getBoundingClientRect().width;
        }
      }

      setShown(
        fitName(name, room, {
          dots: width(name.length, name.length + 1),
          upTo: (end) => width(0, end),
        })
      );
    };

    let showing = true;
    const observer = new ResizeObserver(fit);

    if (line.current !== null) {
      observer.observe(line.current);
    }

    fit();

    // The words are measured again once their font has loaded.
    void (async () => {
      await document.fonts.ready;

      if (showing) {
        fit();
      }
    })();

    return () => {
      showing = false;
      observer.disconnect();
    };
  }, [name]);

  return (
    <span
      className="flex w-full min-w-0"
      title={tooltipText(`${lead} “${name}”`)}
    >
      <span className="flex w-full min-w-0 justify-center" ref={line}>
        <span className="shrink-0 whitespace-pre">{`${lead} `}</span>
        <span className="shrink-0">“</span>
        <span className="relative min-w-0 overflow-hidden whitespace-nowrap">
          {shown}
          {/* The whole name with an ellipsis, never seen: what the cut is measured on. */}
          <span
            aria-hidden="true"
            className="invisible absolute top-0 left-0"
            ref={whole}
          >
            {`${name}…`}
          </span>
        </span>
        <span className="shrink-0">”</span>
      </span>
    </span>
  );
};

/** The words under Retry that only name the item: white words on the picture's darkened foot, not a button. */
const FOOT_CAPTION =
  "w-full px-0.5 py-0.5 text-xs leading-4 tracking-tight text-white/90 text-shadow-xs text-shadow-black/60";

/** Shown after the reason a save failed: what it means for the screenshot. */
const NOT_KEPT = "The screenshot isn’t saved yet.";

/** While the shelf holds the screenshot, Retry is the only add: that it isn't saved, and what the user does on the shelf to get the other add back. For an attachment the place to act comes first, so the card's two lines hold it. There the tile opens to annotate, which the keyboard can't learn from a button that is off, and the tile's own removal brings the other add back (not Discard changes, which would put back the item's other changes too). */
const ON_SHELF = {
  item: "The screenshot is in its item’s details, not saved yet. Annotate it there, or remove it to add it elsewhere.",
  shelf: `${NOT_KEPT} Delete it on the shelf to add it elsewhere.`,
} as const;

/** What follows the reason a save failed: the screenshot isn't saved, and where the shelf holds it, what to do there. */
const afterFailure = (placed: ShotPlaced | null): string =>
  placed === null ? NOT_KEPT : ON_SHELF[placed.to];

/** Why the save failed, reason first, then what `after` says it means for the screenshot, in a compact bar under the picture: two lines, the rest in its tooltip and, with the keyboard on it, scrolled into view. */
const FailureBar = ({
  after,
  message,
}: {
  readonly after: string;
  readonly message: string;
}) => (
  <div className="shrink-0 bg-black/80 px-3 py-1.5 text-white">
    <p
      className="-mx-1 line-clamp-2 max-h-16 rounded-sm px-1 text-xs leading-4 wrap-break-word outline-none focus-visible:line-clamp-none focus-visible:overflow-y-auto focus-visible:ring-2 focus-visible:ring-white"
      role="alert"
      // The keyboard reaches the whole message: on focus it unclamps and scrolls.
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a clamped message the keyboard must be able to read whole.
      tabIndex={0}
      title={tooltipText(`${message} ${after}`)}
    >
      <span className="font-semibold">{message}</span>{" "}
      <span className="text-white/75">{after}</span>
    </p>
  </div>
);

/** The bar under the picture for how the save stands: why it failed. Nothing before a save, and while one writes. */
const SaveBar = ({ save }: { readonly save: ScreenshotView["save"] }) =>
  save.state === "failed" ? (
    <FailureBar after={afterFailure(save.placed)} message={save.message} />
  ) : null;

/**
 * The preview of a new screenshot beside the shelf, without the keyboard. Add to Shelf shows at
 * once. On hover or keyboard focus the picture dims, Copy and Add a Note show beside Add to Shelf,
 * and the corner actions show. While a save runs the pill reads Saving…; a failed save keeps every
 * action in view, says why under the picture, and offers Retry. Once the screenshot is on its item,
 * not saved, Retry is the one pill and a line under it only names the item. Dragging the picture
 * onto an item in the shelf attaches it there, onto the shelf off any item adds it, and into
 * another app it drops as a file. Its note is written in Quick Capture: Add a Note, or a key typed
 * on it, moves the screenshot there.
 */
/**
 * Add a Note, just over Add to Shelf while the pointer or the keyboard is on the preview: the
 * screenshot moves to Quick Capture, to write its note there. It takes no room in the row, so Add to
 * Shelf stays in the card's middle, under the pointer coming to it; beside it, the two wouldn't fit
 * the card without moving it.
 */
const WriteButton = ({
  keys,
  onWrite,
}: {
  readonly keys: string | undefined;
  readonly onWrite: () => void;
}) => (
  <span className="absolute bottom-full left-1/2 mb-1.5 hidden -translate-x-1/2 group-hover:flex group-has-[:focus-visible]:flex group-data-[failed]:flex">
    <Tooltip>
      <TooltipTrigger asChild>
        <Button onClick={onWrite} size="pill-sm" variant="overlay-badge">
          Add a Note
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        Add a Note
        {keys === undefined ? null : <Kbd>{keys}</Kbd>}
      </TooltipContent>
    </Tooltip>
  </span>
);

/** A key that types a character: on the preview, it starts the note in Quick Capture. Space, Return and Tab keep acting on its buttons. */
const typesWords = (event: globalThis.KeyboardEvent): boolean =>
  event.key.length === 1 &&
  event.key !== " " &&
  !event.metaKey &&
  !event.ctrlKey &&
  !event.altKey &&
  !event.isComposing;

const Card = ({ view }: { readonly view: ScreenshotView }) => {
  const { save, seq } = view;
  const [held, setHeld] = useState(false);
  const saving = save.state === "saving";
  const { line, pill, sole } = cardAdds(view);
  const style = view.previewStyle;
  // While the ⋯ menu is open, and for the Esc that closes it: that Esc closes only the menu.
  const menuOpen = useRef(false);

  // ⌘C, by the app menu's Copy, copies the screenshot, as Copy in its ⋯ does.
  useEffect(() => {
    const onCopy = (event: ClipboardEvent): void => {
      event.preventDefault();
      api.copy(seq);
    };

    document.addEventListener("copy", onCopy);

    return () => {
      document.removeEventListener("copy", onCopy);
    };
  }, [seq]);

  // Esc dismisses it; a typed character starts its note in Quick Capture, with that character.
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent): void => {
      if (event.defaultPrevented) {
        return;
      }

      if (menuOpen.current) {
        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        api.dismiss(seq);
      } else if (typesWords(event)) {
        event.preventDefault();
        api.write({ seq, text: event.key });
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [seq]);

  /** A press of the pill: to the item it named, or to the shelf. */
  const add = (item: ItemId | null): void => {
    if (saving) {
      return;
    }

    if (item === null) {
      api.addToShelf({ seq });
    } else {
      api.addToItem({ id: item, seq });
    }
  };

  return (
    <main className="flex h-svh w-svw items-stretch p-2">
      <div
        className="group bg-muted ring-foreground/10 relative flex w-70 shrink-0 flex-col overflow-hidden rounded-2xl shadow-lg ring-1 ring-inset"
        // A failed save keeps every action in view.
        data-failed={
          save.state === "failed" || save.state === "saved" ? "" : undefined
        }
        {...coach("screenshot-card")}
      >
        <div className="relative min-h-0 flex-1">
          {/*
          First in the card, so Tab lands on Add to Shelf first, then Add a Note; drawn above the picture and its dimming.
          Add to Shelf is in the card's middle; with the pointer or the keyboard on the card, Add a Note shows just over it without moving it. Under the only Retry, a line names its item.
        */}
          <div
            className={cn(
              "absolute bottom-3 z-10 flex flex-col items-center gap-y-1",
              // The prototypes' pills are wider than Add to Shelf alone: the card's width, not the room between its corners.
              style === undefined ? "inset-x-12" : "inset-x-3"
            )}
          >
            {style === undefined ? null : (
              <VariantActions
                addKeys={view.keys}
                addLabel={pill.label}
                addName={pill.name}
                onAdd={() => {
                  add(pill.item);
                }}
                onWrite={() => {
                  api.write({ seq });
                }}
                saving={saving}
                variant={style}
              />
            )}
            <div
              className={cn("relative flex", style !== undefined && "hidden")}
            >
              {/* Keyed by its add, so React never turns it into the button of another add: a press goes where the button said when the keyboard came to it. */}
              <Button
                aria-disabled={saving ? true : undefined}
                aria-label={pill.name}
                key={pill.add}
                onClick={() => {
                  add(pill.item);
                }}
                size="pill-sm"
                variant="overlay"
              >
                <Steady labels={PILL_LABELS} shown={pill.label} />
              </Button>
              <WriteButton
                keys={view.keys}
                onWrite={() => {
                  api.write({ seq });
                }}
              />
            </div>
            {line === null ? null : (
              // The pill's name already says it all to a screen reader.
              <p aria-hidden="true" className={FOOT_CAPTION}>
                <Quoted lead={line.lead} name={line.name} />
              </p>
            )}
          </div>
          <button
            aria-label="Drag the screenshot onto an item or into another app"
            className="block h-full w-full cursor-grab active:cursor-grabbing"
            draggable
            // C: no button over the picture; a click on it writes a note.
            onClick={
              style === "caption"
                ? () => {
                    api.write({ seq });
                  }
                : undefined
            }
            onDragStart={(event) => {
              event.preventDefault();
              api.startDrag({ seq });
            }}
            type="button"
          >
            <img
              alt="New screenshot"
              className={cn(
                "h-full w-full object-cover transition duration-200",
                // The prototypes keep the picture sharp, dimmed at most, so what is saved stays in view.
                style === undefined &&
                  "group-hover:blur-xs group-has-[:focus-visible]:blur-xs group-data-[failed]:blur-xs"
              )}
              draggable={false}
              src={view.imageUrl}
            />
          </button>
          {/* The line under the pill is white words with no pill of their own: the picture's foot darkens under them, so they read on a white picture too. */}
          {line === null ? null : (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-linear-to-t from-black/80 via-black/60 to-transparent" />
          )}
          {/* Add a Note and ⋯ show while the pointer is on the card or the keyboard is on one of them; around them the picture still drags. */}
          <div
            className={cn(
              "pointer-events-none absolute inset-0",
              style === undefined ? "bg-black/35" : "bg-black/10",
              REVEAL
            )}
          />
          <div
            className={cn(
              "pointer-events-none absolute inset-0 [&_button]:pointer-events-auto",
              REVEAL
            )}
          >
            <div className="absolute top-2.5 right-2.5">
              <MoreMenu
                addEntry={
                  style === "caption"
                    ? {
                        label: pill.label,
                        onAdd: () => {
                          add(pill.item);
                        },
                      }
                    : undefined
                }
                annotateOff={sole ? ANNOTATE_OFF : undefined}
                held={held}
                onAnnotate={() => {
                  api.annotate({ seq });
                }}
                onCopy={() => {
                  api.copy(seq);
                }}
                onDismiss={() => {
                  api.dismiss(seq);
                }}
                onHold={() => {
                  setHeld(true);
                  api.hold(seq);
                }}
                onOpenChange={(open) => {
                  if (open) {
                    menuOpen.current = true;
                  } else {
                    // After the keydown that closed it has passed the page.
                    setTimeout(() => {
                      menuOpen.current = false;
                    }, 0);
                  }
                }}
                onSaveToDownloads={() => {
                  api.saveToDownloads(seq);
                }}
              />
            </div>
          </div>
        </div>
        {style === "caption" ? (
          <KeysCaption addKeys={view.keys} saving={saving} />
        ) : null}
        <SaveBar save={save} />
      </div>
    </main>
  );
};

/**
 * While the pointer is on the card, or the keyboard is on one of its
 * actions, main keeps it on screen; once both leave, its time runs again.
 */
const useHoverReport = (): void => {
  useEffect(() => {
    const page = document.documentElement;
    let pointer = false;
    let keyboard = false;

    const report = (): void => {
      api.hover(pointer || keyboard);
    };

    const enter = (): void => {
      pointer = true;
      report();
    };

    const leave = (): void => {
      pointer = false;
      report();
    };

    // Only focus the keyboard moved, as the actions show for it: a clicked button keeps focus after the pointer leaves.
    const focusIn = (event: FocusEvent): void => {
      keyboard =
        event.target instanceof Element &&
        event.target.matches(":focus-visible");
      report();
    };

    const focusOut = (event: FocusEvent): void => {
      if (event.relatedTarget === null) {
        keyboard = false;
        report();
      }
    };

    page.addEventListener("pointerenter", enter);
    page.addEventListener("pointerleave", leave);
    page.addEventListener("focusin", focusIn);
    page.addEventListener("focusout", focusOut);

    return () => {
      page.removeEventListener("pointerenter", enter);
      page.removeEventListener("pointerleave", leave);
      page.removeEventListener("focusin", focusIn);
      page.removeEventListener("focusout", focusOut);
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
