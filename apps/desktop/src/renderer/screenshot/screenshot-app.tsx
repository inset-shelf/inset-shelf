import {
  AppWindowIcon,
  Attachment01Icon,
  Calendar03Icon,
  Cancel01Icon,
  CheckListIcon,
  Copy01Icon,
  Download01Icon,
  Link01Icon,
  NoteEditIcon,
  PaintBrush01Icon,
  PenTool01Icon,
  PinIcon,
  TextAlignLeftIcon,
  Unlink03Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import type {
  NoteSection,
  ScreenshotView,
  ShotPlaced,
} from "@shared/contracts";
import { bindingText } from "@shared/keybindings";
import type { ItemId } from "@shared/shelf";
import type { TutorialAction, TutorialView } from "@shared/tutorial";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import { InputGroupButton } from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { screenshotBridge } from "@/shared/bridge";
import { SourceLine, useCaptureSource } from "@/shared/capture-source";
import { tooltipText } from "@/shared/clamp";
import { ComposerDetails } from "@/shared/composer-details";
import { isMac } from "@/shared/platform";
import { QuickCaptureComposer } from "@/shared/quick-capture-composer";
import { useComposerDetails } from "@/shared/use-composer-details";
import { usePushedView } from "@/shared/use-pushed-view";
import type { MarkdownFieldHandle } from "@/shelf/markdown-field";
import { coach } from "@/tutorial/anchors";
import { PageHints } from "@/tutorial/hint-layer";

import { cardAdds, PILL_LABEL } from "./card-adds";
import { cardCaption, cardComposer } from "./card-composer";
import { fitName } from "./fit-name";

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

/** A round white button in a corner of the card, named on hover. With `off` it stays in its corner, dimmed, can't be pressed, and says that reason on hover. */
const CornerButton = ({
  className,
  icon,
  label,
  off,
  onClick,
  pressed,
}: {
  readonly className: string;
  readonly icon: typeof Cancel01Icon;
  readonly label: string;
  readonly off?: string;
  readonly onClick: () => void;
  readonly pressed?: boolean;
}) => {
  const button = (
    <Button
      aria-label={label}
      aria-pressed={pressed}
      disabled={off !== undefined}
      onClick={onClick}
      size="icon-round"
      variant="overlay"
    >
      <HugeiconsIcon icon={icon} strokeWidth={pressed === true ? 2.5 : 2} />
    </Button>
  );

  return (
    <div className={cn("absolute", className)}>
      <Tooltip>
        <TooltipTrigger asChild>
          {/* A disabled button takes no pointer: the span around it does, among corners that let the pointer through to the picture, and says why the button is off. */}
          {off === undefined ? (
            button
          ) : (
            <span className="pointer-events-auto flex">{button}</span>
          )}
        </TooltipTrigger>
        <TooltipContent>{off ?? label}</TooltipContent>
      </Tooltip>
    </div>
  );
};

/** Shows with the card's other actions: while the pointer or the keyboard is on the card, and while a failed save keeps it open. */
const REVEAL =
  "opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-has-[:focus-visible]:opacity-100 group-data-[failed]:opacity-100";

/** Takes clicks only while it shows. */
const REVEAL_CLICKS =
  "group-hover:pointer-events-auto group-has-[:focus-visible]:pointer-events-auto group-data-[failed]:pointer-events-auto";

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

/** Under the composer while an item holds the picture: why it takes no words. */
const NO_CAPTION = "A screenshot in an item takes no caption.";

/** In place of ON_SHELF.item while the composer keeps words typed before the item took the picture: why Retry is off, and how both are kept. */
const WORDS_KEPT =
  "The screenshot is in its item’s details, not saved yet, and takes no caption there. Remove it from the item, then Add to Shelf keeps your words with it.";

/** Once a write landed the screenshot on its item while the composer keeps words: that it is saved without them, and how both are kept. Dismiss stays for words the user gives up. */
const SAVED_WORDS_LEFT = {
  after:
    "It takes no caption there. Remove it from the item, then Add to Shelf keeps your words with it.",
  message: "The screenshot is saved in its item, without your words.",
} as const;

/** Why the save failed, or that it left the composer's words behind, reason first, then what `after` says it means for the screenshot, in a compact bar under the picture: two lines, the rest in its tooltip and, with the keyboard on it, scrolled into view. */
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

/** The bar under the picture for how the save stands: why it failed, or that it left the composer's words behind. Nothing before a save, and while one writes. */
const SaveBar = ({
  keepsWords,
  save,
}: {
  readonly keepsWords: boolean;
  readonly save: ScreenshotView["save"];
}) => {
  if (save.state === "saved") {
    return <FailureBar {...SAVED_WORDS_LEFT} />;
  }

  return save.state === "failed" ? (
    <FailureBar
      after={keepsWords ? WORDS_KEPT : afterFailure(save.placed)}
      message={save.message}
    />
  ) : null;
};

/**
 * A screenshot card beside the shelf, paired with an inline composer whose
 * words save as its caption. On the card, Add to Shelf shows at once. On
 * hover or keyboard focus the picture dims, Copy shows beside Add to Shelf,
 * and the corner actions show. While a save runs the pill reads Saving…; a
 * failed save keeps every action in view, says why under the picture, and
 * offers Retry. Once the screenshot is on its item, not saved, Retry is the
 * one pill and a line under it only names the item. Dragging the picture
 * onto an item in the shelf attaches it there, and onto the shelf off any
 * item adds it with the composer's caption; into another app, it drops as a
 * file. While an item holds the picture, the composer takes no words and
 * saves none (card-composer.ts); words typed before stay in it, and turn
 * that Retry off. Main hears the words as they change, so a write that lands
 * the screenshot on its item never closes the card over them: it stays, and
 * says the screenshot is saved without them.
 */
/** While the note is open, Return in it adds the card to the shelf: the key shows on that button. */
const ReturnKey = ({ shown }: { readonly shown: boolean }) =>
  // The pill is white in both themes: the key takes its ink, not the theme's.
  shown ? (
    <Kbd className="h-4 min-w-4 bg-current/10 px-0.5 text-inherit">↩</Kbd>
  ) : null;

/** Where the screenshot was taken, above the note, in the line the shelf's rows say it in. */
const CardSource = ({
  source,
}: {
  readonly source: ReturnType<typeof useCaptureSource>;
}) => {
  if (!source.known || source.from === null) {
    return null;
  }

  // The card has no "+" menu: leaving the source out, and putting it back, sits on its own line.
  return (
    <div className="flex min-w-0 items-center gap-1">
      {source.keep ? (
        <SourceLine context={source.from} />
      ) : (
        <p className="text-muted-foreground min-w-0 truncate text-xs line-through">
          {source.label}
        </p>
      )}
      <IconTip label={source.keep ? "Leave out source" : "Put back source"}>
        <Button
          aria-label={source.keep ? "Leave out source" : "Put back source"}
          onClick={() => {
            source.toggle();
          }}
          size="icon-xs"
          type="button"
          variant="quiet"
        >
          <HugeiconsIcon icon={source.keep ? Unlink03Icon : Link01Icon} />
        </Button>
      </IconTip>
    </div>
  );
};

/** An icon button's name, and its keys where it has them, on hover: as the shelf's icon buttons say theirs. */
const IconTip = ({
  children,
  keys,
  label,
}: {
  readonly children: ReactNode;
  readonly keys?: string | null;
  readonly label: string;
}) => (
  <Tooltip>
    <TooltipTrigger asChild>{children}</TooltipTrigger>
    <TooltipContent>
      {label}
      {keys === undefined || keys === null ? null : (
        <Kbd>{bindingText(keys, isMac)}</Kbd>
      )}
    </TooltipContent>
  </Tooltip>
);

/**
 * At the foot of the card's note: what the panel's "+" adds, as quiet icon buttons, since the card has
 * room for them: Due, Next Steps and Description, then a window, files and a drawing.
 */
const DetailButtons = ({
  onAdd,
  onAttach,
  onDraw,
  onLink,
  shortcuts,
}: {
  readonly onAdd: (field: "due" | "steps" | "description") => void;
  readonly onAttach: () => void;
  readonly onDraw: () => void;
  readonly onLink: () => void;
  readonly shortcuts: ScreenshotView["shortcuts"];
}) => {
  const buttons = [
    {
      icon: Calendar03Icon,
      keys: shortcuts.due,
      label: "Due Date",
      run: () => {
        onAdd("due");
      },
    },
    {
      icon: CheckListIcon,
      keys: shortcuts.steps,
      label: "Next Steps",
      run: () => {
        onAdd("steps");
      },
    },
    {
      icon: TextAlignLeftIcon,
      keys: shortcuts.description,
      label: "Description",
      run: () => {
        onAdd("description");
      },
    },
    {
      icon: AppWindowIcon,
      keys: shortcuts.newWindowLink,
      label: "Link Window…",
      run: onLink,
    },
    {
      icon: Attachment01Icon,
      keys: shortcuts.attachFiles,
      label: "Attach Files",
      run: onAttach,
    },
    {
      icon: PenTool01Icon,
      keys: shortcuts.newDrawing,
      label: "New Drawing",
      run: onDraw,
    },
  ];

  return buttons.map((button) => (
    <IconTip key={button.label} keys={button.keys} label={button.label}>
      <InputGroupButton
        aria-label={button.label}
        onClick={() => {
          button.run();
        }}
        size="icon-xs"
        variant="quiet"
      >
        <HugeiconsIcon icon={button.icon} />
      </InputGroupButton>
    </IconTip>
  ));
};

/** Add a Note, mirroring Copy on the other side of Add to Shelf: the note opens beside the card, as the capture keys open it. */
const WriteButton = ({
  keys,
  onWrite,
  shown,
}: {
  readonly keys: string | undefined;
  readonly onWrite: () => void;
  readonly shown: boolean;
}) =>
  shown ? (
    <span
      className={cn(
        "pointer-events-none absolute inset-y-0 right-full mr-1.5 flex items-center",
        REVEAL,
        REVEAL_CLICKS
      )}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            aria-label="Add a Note"
            onClick={onWrite}
            size="icon-round-xs"
            variant="overlay"
          >
            <HugeiconsIcon icon={NoteEditIcon} strokeWidth={2} />
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          Add a Note
          {keys === undefined ? null : <Kbd>{keys}</Kbd>}
        </TooltipContent>
      </Tooltip>
    </span>
  ) : null;

const Card = ({ view }: { readonly view: ScreenshotView }) => {
  const { save, seq } = view;
  const [held, setHeld] = useState(false);
  const [text, setText] = useState("");
  // The section this screenshot goes to, picked with "#" or the section button; null for the default.
  const [noteSection, setNoteSection] = useState<NoteSection | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  // Due, next steps and a description added on the card, saved with it.
  const fields = useComposerDetails();
  const anyMenuOpen = menuOpen || fields.dueMenuOpen || fields.calendarOpen;

  // Main keeps the card while a menu is open, the Due menu and its calendar too.
  useEffect(() => {
    api.menuOpen(anyMenuOpen);
  }, [anyMenuOpen]);
  const [focused, setFocused] = useState(false);
  const fieldRef = useRef<MarkdownFieldHandle>(null);

  // Where the screenshot was taken, as the same chip Quick Capture shows.
  // Where the screenshot was taken, in the quiet line Quick Capture and the shelf's rows show it in.
  const source = useCaptureSource({ keepAtFirst: true, source: view.source });

  const keepSource = source.keep;
  // At rest the card shows alone, with Add to Shelf its one action; the note opens beside it.
  const writing = view.writing === true;
  const saving = save.state === "saving";
  const { line, pill, sole } = cardAdds(view);
  const worded = text.trim() !== "";
  const { keepsWords, locked } = cardComposer(save, text);

  const typing = focused || menuOpen || worded;

  useEffect(() => {
    api.typing(typing);
  }, [typing]);

  // An open picker holds the card as a caption does: a newer screenshot must not close it.
  const captioned = menuOpen || worded;

  useEffect(() => {
    api.captioned(captioned);
  }, [captioned]);

  const draft = cardCaption(text);

  useEffect(() => {
    api.draft({ keepSource, note: draft, section: noteSection, seq });
  }, [draft, keepSource, noteSection, seq]);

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

  /** The composer's words go with it as its caption. */
  const addToShelf = (note: string = text): void => {
    if (!saving && !locked) {
      api.addToShelf({
        details: fields.details,
        keepSource,
        note: cardCaption(note),
        section: noteSection,
        seq,
      });
    }
  };

  /** A press of the pill: to the item it named, or to the shelf with the composer's words. */
  const add = (item: ItemId | null): void => {
    if (item === null) {
      addToShelf();
    } else if (!saving && !keepsWords) {
      api.addToItem({ id: item, seq });
    }
  };

  return (
    <main className="flex h-svh w-svw items-stretch gap-2.5 p-2">
      {writing ? (
        <section
          aria-label="Quick capture for screenshot"
          className={cn(
            "bg-popover text-popover-foreground border-foreground/15 flex min-w-0 flex-1 flex-col rounded-2xl border p-2.5 shadow-lg",
            locked && "opacity-60"
          )}
          // No typing, no Return, no Save and no add menu while it is locked: the words in it stay as they are.
          inert={locked}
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
            aboveField={<CardSource source={source} />}
            // Its detail buttons sit at the field's foot instead.
            addMenuShown={false}
            canSubmitEmpty
            // The note fills the pane until details come; then it keeps a line and its buttons, whole, and the pane scrolls to the details.
            className="-m-1 flex min-h-0 flex-1 flex-col overflow-y-auto p-1 [&_[data-slot=input-group]]:min-h-auto [&_[data-slot=input-group]]:shrink-0"
            fieldFooter={
              <DetailButtons
                onAdd={(field) => {
                  fields.addField(field);
                }}
                onAttach={() => {
                  api.attachFiles(seq);
                }}
                onDraw={() => {
                  api.newDrawing(seq);
                }}
                onLink={() => {
                  api.newWindowLink(seq);
                }}
                shortcuts={view.shortcuts}
              />
            }
            editorClassName="min-h-7 flex-1 overflow-y-auto py-1 pr-2 pl-1.5"
            fieldRef={fieldRef}
            footerHint={locked ? NO_CAPTION : undefined}
            onEscape={() => {
              api.dismiss(seq);
            }}
            onFocusChange={setFocused}
            onMenuOpenChange={setMenuOpen}
            onOpenShelf={() => {
              api.openShelf(seq);
            }}
            noteSection={noteSection}
            onNoteSectionChange={setNoteSection}
            onSubmit={(markdown) => {
              addToShelf(markdown);
            }}
            onTextChange={setText}
            placeholder="Add a note…"
            sections={view.sections}
            shortcuts={view.shortcuts}
            // Add to Shelf on the card saves, as at rest: one save action, and Return in the note presses it.
            submitShown={false}
            submitting={locked}
            text={text}
          >
            <ComposerDetails
              {...fields.fieldProps}
              dueKeys={
                view.shortcuts.due === null
                  ? null
                  : bindingText(view.shortcuts.due, isMac)
              }
              onFocusNote={() => {
                fieldRef.current?.focus();
              }}
              // The card's window is shorter than the calendar: quick days here, any day on the shelf.
              pickDate={false}
            />
          </QuickCaptureComposer>
        </section>
      ) : null}
      <div
        className="group bg-muted ring-foreground/10 relative flex w-70 shrink-0 flex-col overflow-hidden rounded-2xl shadow-lg ring-1 ring-inset"
        // A screenshot saved without the composer's words keeps every action in view, as a failed save does.
        data-failed={
          save.state === "failed" || save.state === "saved" ? "" : undefined
        }
        {...coach("screenshot-card")}
      >
        <div className="relative min-h-0 flex-1">
          {/*
          First in the card, so Tab from the composer lands on Add to Shelf first, then Copy; drawn above the picture and its dimming.
          Add to Shelf is in the card's middle, and Copy shows beside it without taking room in the row, so it never moves; under the only Retry, a line names its item, between the corner buttons.
        */}
          <div className="absolute inset-x-12 bottom-3 z-10 flex flex-col items-center gap-y-1">
            <div className="relative flex">
              {/* Keyed by its add, so React never turns it into the button of another add: a press goes where the button said when the keyboard came to it. */}
              <Button
                aria-disabled={saving || keepsWords ? true : undefined}
                aria-label={pill.name}
                key={pill.add}
                onClick={() => {
                  add(pill.item);
                }}
                size="pill-sm"
                variant="overlay"
              >
                <Steady labels={PILL_LABELS} shown={pill.label} />
                <ReturnKey shown={writing && pill.item === null} />
              </Button>
              <WriteButton
                keys={view.keys}
                onWrite={() => {
                  api.write(seq);
                }}
                shown={!writing}
              />
              {/* An icon, not the word: beside Add to Shelf in the card's middle, the word would reach under the corner button. */}
              <span
                className={cn(
                  "pointer-events-none absolute inset-y-0 left-full ml-1.5 flex items-center",
                  REVEAL,
                  REVEAL_CLICKS
                )}
              >
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      aria-label="Copy"
                      onClick={() => {
                        api.copy(seq);
                      }}
                      size="icon-round-xs"
                      variant="overlay"
                    >
                      <HugeiconsIcon icon={Copy01Icon} strokeWidth={2} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Copy</TooltipContent>
                </Tooltip>
              </span>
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
            onDragStart={(event) => {
              event.preventDefault();
              api.startDrag({
                keepSource,
                note: cardCaption(text),
                section: noteSection,
                seq,
              });
            }}
            type="button"
          >
            <img
              alt="New screenshot"
              className="h-full w-full object-cover transition duration-200 group-hover:blur-xs group-has-[:focus-visible]:blur-xs group-data-[failed]:blur-xs"
              draggable={false}
              src={view.imageUrl}
            />
          </button>
          {/* The line under the pill is white words with no pill of their own: the picture's foot darkens under them, so they read on a white picture too. */}
          {line === null ? null : (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-linear-to-t from-black/80 via-black/60 to-transparent" />
          )}
          {/* The other actions show while the pointer is on the card or the keyboard is on one of them; between them the picture still drags. */}
          <div
            className={cn(
              "pointer-events-none absolute inset-0 bg-black/35",
              REVEAL
            )}
          />
          <div
            className={cn(
              "pointer-events-none absolute inset-0 [&_button]:pointer-events-auto",
              REVEAL
            )}
          >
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
              off={sole ? ANNOTATE_OFF : undefined}
              onClick={() => {
                api.annotate({
                  details: fields.details,
                  keepSource,
                  note: cardCaption(text),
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
        <SaveBar keepsWords={keepsWords} save={save} />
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
