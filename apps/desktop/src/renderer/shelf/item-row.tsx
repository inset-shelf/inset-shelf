import {
  ArrowRight01Icon,
  File01Icon,
  MoreHorizontalIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import type { NotSavedItem } from "@shared/contracts";
import { itemText, TEXT_MAX } from "@shared/shelf";
import type {
  FileItem,
  ImageItem,
  ShelfItem,
  Step,
  TextItem,
  WindowRef,
} from "@shared/shelf";
import { keyText } from "@shared/shortcut";
import { useEffect, useRef, useState } from "react";
import type { MouseEvent, ReactNode } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { isMac } from "@/shared/platform";
import { coach } from "@/tutorial/anchors";

import { NotSavedLine } from "./banners";
import { liveEdits } from "./drafts";
import {
  BadgeLine,
  CARD,
  Expansion,
  imageCaption,
  KIND_LABEL,
  LinkList,
  metaText,
  PICTURE_FRAME,
  PinnedImage,
  placedBadges,
  SourceRow,
  TagStripe,
} from "./item-card";
import { metaBadges } from "./item-meta";
import type { LiveEdit } from "./live-edits";
import { Markdown } from "./markdown";
import { MarkdownField } from "./markdown-field";
import type { MenuAnchor } from "./menus";
import type { ItemDrag } from "./use-item-drag";
import { isTextField } from "./use-shelf-keys";

/**
 * Focus on an item's row itself, where Return edits, Space checks off and ⌫
 * deletes. False when the row is gone or hidden.
 */
export const focusRow = (row: Element | null): boolean => {
  const target =
    row?.querySelector<HTMLElement>("[data-row-keys]") ??
    row?.querySelector<HTMLElement>("[data-details-button]") ??
    null;

  target?.focus({ preventScroll: true });

  return target !== null && document.activeElement === target;
};

/** A right-click on any part of an item opens its menu at the pointer. */
const contextMenuAt =
  (open: RowHandlers["onContextMenu"]) =>
  (event: MouseEvent): void => {
    event.preventDefault();
    open({
      align: "start",
      height: 0,
      width: 0,
      x: event.clientX,
      y: event.clientY,
    });
  };

/** An attached file's name; it drags out like an image. */
const FileName = ({
  item,
  onContextMenu,
  onDragImage,
  onSelect,
}: {
  readonly item: FileItem;
} & Pick<RowHandlers, "onContextMenu" | "onDragImage" | "onSelect">) => (
  <button
    className="focus-visible:ring-ring/50 flex min-w-0 cursor-grab items-center gap-2 rounded-sm text-left text-sm outline-none focus-visible:ring-3 active:cursor-grabbing"
    draggable
    data-row-keys
    onClick={onSelect}
    onContextMenu={contextMenuAt(onContextMenu)}
    onDragStart={(event) => {
      // A system drag of the file itself, not the card's move within the shelf.
      event.preventDefault();
      event.stopPropagation();
      onDragImage();
    }}
    title="Drag into another app"
    type="button"
  >
    <HugeiconsIcon
      className="text-muted-foreground shrink-0"
      icon={File01Icon}
      size={16}
    />
    <span
      className={cn(
        "truncate",
        item.done && "text-muted-foreground line-through"
      )}
    >
      {item.file.name}
    </span>
  </button>
);

export interface RowHandlers {
  /** Opens the page an item was captured from, or a link in it. */
  readonly onOpenLink: (url?: string) => void;
  readonly onSelect: () => void;
  /** Opens the item's menu: at the pointer for a right-click, under ⋯ for the button. */
  readonly onContextMenu: (anchor: MenuAnchor) => void;
  /** Double-clicking an image opens it large, to look at or draw on. */
  readonly onOpen: () => void;
  /** Double-clicking a text item edits it. */
  readonly onEdit: () => void;
  readonly onToggle: () => void;
  readonly onEditText: (text: string) => void;
  readonly onEditNote: (note: string) => void;
  readonly onStopEditing: () => void;
  readonly onDragImage: () => void;
  /** Escape in a note, which saves as it is typed, hides the shelf. */
  readonly onHide: () => void;
  /** Ticks a next step in the open row. */
  readonly onToggleStep: (step: Step) => void;
  readonly onReopenWindow: (window: WindowRef) => void;
  /** The details view (→). */
  readonly onShowDetails: () => void;
  /** Not saved: saves the shelf again. */
  readonly onRetrySave: () => void;
  /** Not saved: Discard changes, or Delete for an item the disk has never held. */
  readonly onDiscardChanges: () => void;
}

export interface ItemRowProps extends RowHandlers {
  readonly item: ShelfItem;
  /** One of the first run's example items (the tutorial's), tagged so. */
  readonly example?: boolean;
  readonly selected: boolean;
  readonly editing: boolean;
  readonly copied: boolean;
  /** Lets the card be dragged to another section (use-item-drag.ts). */
  readonly dragProps: ReturnType<ItemDrag["itemProps"]>;
  /** The card is being dragged, so it shows faded. */
  readonly dragging: boolean;
  /** Picked along with others (⌘-click, ⇧-click, ⌘A): outlined, but not opened. */
  readonly picked: boolean;
  /** ⌘-click (Ctrl elsewhere) toggles the card in the picks; ⇧-click picks a range. */
  readonly onPick: (mode: "toggle" | "range") => void;
  /** Today, for the Due chip. */
  readonly now: Date;
  /** A failed save left this item's changes unwritten. */
  readonly notSaved: NotSavedItem | undefined;
}

/** What an item is called on its row's buttons: its words, or its title when it has one. */
const rowName = (item: ShelfItem): string =>
  item.kind === "text" ? item.text : (item.title ?? itemText(item));

/**
 * Edits a text item in place, with its Markdown formatted as it is typed;
 * ⌘↩ or Return saves, ⇧↩ adds a line or list item, Escape keeps the old text.
 * The words reach main as they are typed, after a short pause, so main
 * holds them as it holds every other edit (Round 7).
 */
export const TextEditor = ({
  item,
  onDone,
  onSave,
}: {
  readonly item: TextItem;
  readonly onSave: (text: string) => void;
  readonly onDone: () => void;
}) => {
  const [text, setText] = useState(item.text);
  // Escape throws the edit away; the blur that follows must not save it.
  const cancelled = useRef(false);
  const live = useRef<LiveEdit | null>(null);

  // Opened at the first key, while the item still holds the words the field opened with.
  const edit = (): LiveEdit => {
    const current =
      live.current ??
      liveEdits.open({ original: item.text, owner: item.id, send: onSave });

    live.current = current;

    return current;
  };

  // A row that goes away mid-edit still sends what was typed.
  useEffect(
    () => () => {
      live.current?.flush();
    },
    []
  );

  const finish = (markdown: string): void => {
    if (cancelled.current) {
      return;
    }

    cancelled.current = true;
    edit().finish(markdown);
    onDone();
  };

  return (
    <div className="border-input dark:bg-input/30 focus-within:border-ring focus-within:ring-ring/50 rounded-lg border px-2.5 py-2 focus-within:ring-3">
      <MarkdownField
        ariaLabel="Edit item"
        autoFocus
        keys={{
          onEscape: () => {
            cancelled.current = true;
            live.current?.cancel();
            onDone();
          },
          onSubmit: finish,
        }}
        onBlur={(markdown) => {
          // An untouched note keeps its own Markdown, not the field's rewrite of it.
          finish(markdown === text ? markdown : text);
        }}
        followValue={false}
        onChange={(markdown) => {
          setText(markdown);
          edit().change(markdown);
        }}
        value={item.text}
      />
    </div>
  );
};

/** The note under an image or a file saves as you type; the main process waits for a pause before writing. */
const NoteField = ({
  autoFocus,
  item,
  onChange,
  onDone,
  onHide,
}: {
  readonly item: ImageItem | FileItem;
  readonly autoFocus: boolean;
  readonly onChange: (note: string) => void;
  readonly onDone: () => void;
  readonly onHide: () => void;
}) => {
  const [note, setNote] = useState(item.note);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (autoFocus) {
      ref.current?.focus();
    }
  }, [autoFocus]);

  return (
    <Textarea
      aria-label={
        item.kind === "image" ? "Note for this image" : "Note for this file"
      }
      className="min-h-0 resize-none"
      maxLength={TEXT_MAX}
      onChange={(event) => {
        setNote(event.target.value);
        onChange(event.target.value);
      }}
      onKeyDown={(event) => {
        const escape = event.key === "Escape";

        if (
          escape ||
          (event.key === "Enter" &&
            !event.shiftKey &&
            !event.nativeEvent.isComposing)
        ) {
          event.preventDefault();
          event.stopPropagation();
          event.currentTarget.blur();
          onDone();

          if (escape) {
            onHide();
          }
        }
      }}
      placeholder="What matters here?"
      ref={ref}
      rows={1}
      value={note}
    />
  );
};

/**
 * The note under an image or file as text: two lines until the item is
 * selected. A double-click, Return or Edit Caption opens it for typing.
 */
const NoteText = ({
  item,
  onContextMenu,
  onEdit,
  onSelect,
  selected,
}: {
  readonly item: ImageItem | FileItem;
  readonly selected: boolean;
} & Pick<RowHandlers, "onContextMenu" | "onEdit" | "onSelect">) =>
  item.note === "" ? null : (
    <button
      className={cn(
        "focus-visible:ring-ring/50 rounded-sm text-left text-sm leading-snug break-words whitespace-pre-wrap outline-none focus-visible:ring-3",
        // Under a title the caption is the second line, quiet as it is in details.
        item.title !== null && "text-muted-foreground",
        item.done && "text-muted-foreground line-through"
      )}
      data-row-keys
      onClick={onSelect}
      onContextMenu={contextMenuAt(onContextMenu)}
      onDoubleClick={onEdit}
      type="button"
    >
      {/* A clamp has no effect on a button itself, only on a box inside it. */}
      <span className={cn("block", !selected && "line-clamp-2")}>
        {item.note}
      </span>
    </button>
  );

/** The picture, which selects on click, opens large on a double-click and drags out as a file. */
const Picture = ({
  compact,
  item,
  onContextMenu,
  onDragImage,
  onOpen,
  onSelect,
}: {
  readonly item: ImageItem;
  readonly compact: boolean;
} & Pick<
  RowHandlers,
  "onContextMenu" | "onDragImage" | "onOpen" | "onSelect"
>) => (
  <button
    aria-label={`Select: ${imageCaption(item)}`}
    className={cn(
      PICTURE_FRAME,
      "focus-visible:ring-ring/50 cursor-grab outline-none focus-visible:ring-3 active:cursor-grabbing",
      compact ? "w-24" : "w-full"
    )}
    draggable
    data-row-keys
    onClick={onSelect}
    onContextMenu={contextMenuAt(onContextMenu)}
    onDoubleClick={onOpen}
    onDragStart={(event) => {
      // A system drag of the file itself, not the card's move within the shelf.
      event.preventDefault();
      event.stopPropagation();
      onDragImage();
    }}
    title="Double-click to open, or drag into another app"
    type="button"
  >
    <PinnedImage compact={compact} item={item} />
  </button>
);

/** Unselected images are a thumbnail beside their note; the selected one opens full width, with a field for its note only while it is edited. */
const ImageBody = ({
  editing,
  item,
  onContextMenu,
  onDragImage,
  onEdit,
  onEditNote,
  onHide,
  onOpen,
  onSelect,
  onStopEditing,
  selected,
}: {
  readonly item: ImageItem;
  readonly selected: boolean;
  readonly editing: boolean;
} & Pick<
  RowHandlers,
  | "onContextMenu"
  | "onDragImage"
  | "onEdit"
  | "onEditNote"
  | "onHide"
  | "onOpen"
  | "onSelect"
  | "onStopEditing"
>) => {
  if (!selected && !editing) {
    return (
      <div className="flex gap-2.5">
        <Picture
          compact
          item={item}
          onContextMenu={onContextMenu}
          onDragImage={onDragImage}
          onOpen={onOpen}
          onSelect={onSelect}
        />
        <button
          className={cn(
            "focus-visible:ring-ring/50 flex min-w-0 flex-1 items-start rounded-sm text-left text-sm leading-snug break-words outline-none focus-visible:ring-3",
            item.note === "" && "text-muted-foreground",
            item.done && "text-muted-foreground line-through"
          )}
          data-row-keys
          onClick={onSelect}
          onContextMenu={contextMenuAt(onContextMenu)}
          type="button"
        >
          {/* A clamp has no effect on a button itself, only on a box inside it. */}
          {item.title === null ? (
            <span className="line-clamp-2 min-w-0">
              {item.note === "" ? KIND_LABEL[item.via] : item.note}
            </span>
          ) : (
            <span className="flex min-w-0 flex-col">
              <span className="line-clamp-2 font-medium">{item.title}</span>
              {item.note === "" ? null : (
                <span className="text-muted-foreground line-clamp-1">
                  {item.note}
                </span>
              )}
            </span>
          )}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      <Picture
        compact={false}
        item={item}
        onContextMenu={onContextMenu}
        onDragImage={onDragImage}
        onOpen={onOpen}
        onSelect={onSelect}
      />
      {item.title === null ? null : (
        <p
          className={cn(
            "text-sm leading-snug font-medium break-words",
            item.done && "text-muted-foreground line-through"
          )}
        >
          {item.title}
        </p>
      )}
      {editing ? (
        <NoteField
          autoFocus
          item={item}
          key={item.id}
          onChange={onEditNote}
          onDone={onStopEditing}
          onHide={onHide}
        />
      ) : (
        <NoteText
          item={item}
          onContextMenu={onContextMenu}
          onEdit={onEdit}
          onSelect={onSelect}
          selected={selected}
        />
      )}
    </div>
  );
};

/** An attached file's name with its note: a field while the file is selected, else the note as text. */
const FileBody = ({
  badges,
  editing,
  item,
  onContextMenu,
  onDragImage,
  onEdit,
  onEditNote,
  onHide,
  onSelect,
  onStopEditing,
  selected,
}: {
  readonly item: FileItem;
  readonly selected: boolean;
  readonly editing: boolean;
  /** Without a source line, the badges sit on the file's own line. */
  readonly badges: readonly ReactNode[];
} & Pick<
  RowHandlers,
  | "onContextMenu"
  | "onDragImage"
  | "onEdit"
  | "onEditNote"
  | "onHide"
  | "onSelect"
  | "onStopEditing"
>) => (
  <div className="flex min-w-0 flex-col gap-2">
    {item.title === null ? null : (
      <button
        className={cn(
          "focus-visible:ring-ring/50 rounded-sm text-left text-sm leading-snug font-medium break-words outline-none focus-visible:ring-3",
          item.done && "text-muted-foreground line-through"
        )}
        data-row-keys
        onClick={onSelect}
        onContextMenu={contextMenuAt(onContextMenu)}
        type="button"
      >
        <span className={cn("block", !selected && "line-clamp-2")}>
          {item.title}
        </span>
      </button>
    )}
    <BadgeLine badges={badges} reach={item.title !== null}>
      <FileName
        item={item}
        onContextMenu={onContextMenu}
        onDragImage={onDragImage}
        onSelect={onSelect}
      />
    </BadgeLine>
    {editing ? (
      <NoteField
        autoFocus
        item={item}
        key={item.id}
        onChange={onEditNote}
        onDone={onStopEditing}
        onHide={onHide}
      />
    ) : (
      <NoteText
        item={item}
        onContextMenu={onContextMenu}
        onEdit={onEdit}
        onSelect={onSelect}
        selected={selected}
      />
    )}
  </div>
);

/** A text item's words, clamped to two lines until it is selected, and its links while it is. */
const TextBody = ({
  editing,
  item,
  onContextMenu,
  onEdit,
  onEditText,
  onOpenLink,
  onSelect,
  onStopEditing,
  selected,
}: {
  readonly item: TextItem;
  readonly selected: boolean;
  readonly editing: boolean;
} & Pick<
  RowHandlers,
  | "onContextMenu"
  | "onEdit"
  | "onEditText"
  | "onOpenLink"
  | "onSelect"
  | "onStopEditing"
>) => {
  if (editing) {
    return (
      <TextEditor item={item} onDone={onStopEditing} onSave={onEditText} />
    );
  }

  const words = cn(
    "text-sm leading-snug break-words",
    item.done && "text-muted-foreground line-through"
  );

  return (
    <>
      {/* Open, its links work; closed, the whole text selects the card and shows two lines. */}
      {selected ? (
        // Where focus comes back to from details: the row, whose keys are Return and Space.
        <div className="rounded-sm outline-none" data-row-keys tabIndex={-1}>
          <Markdown
            className={words}
            interactive
            onOpenLink={onOpenLink}
            text={item.text}
          />
        </div>
      ) : (
        <button
          className={cn(
            "focus-visible:ring-ring/50 rounded-sm text-left outline-none focus-visible:ring-3",
            words
          )}
          data-row-keys
          onClick={onSelect}
          onContextMenu={contextMenuAt(onContextMenu)}
          onDoubleClick={onEdit}
          type="button"
        >
          <Markdown
            className="line-clamp-2"
            interactive={false}
            onOpenLink={onOpenLink}
            text={item.text}
          />
        </button>
      )}
      {selected && item.links.length > 0 ? (
        <LinkList links={item.links} onOpenLink={onOpenLink} />
      ) : null}
    </>
  );
};

export const ItemRow = (props: ItemRowProps) => {
  const { copied, editing, item, selected } = props;
  const badges = placedBadges(item, metaBadges(item, props.now, selected));

  return (
    <li
      aria-current={selected ? "true" : undefined}
      className={cn(
        CARD,
        selected || props.picked
          ? "border-primary"
          : "border-foreground/10 hover:border-foreground/20",
        props.picked && "bg-primary/10",
        props.dragging && "opacity-40"
      )}
      data-item-id={item.id}
      // A modified click picks instead of opening; caught before the card's own buttons see it.
      onClickCapture={(event) => {
        const toggle = isMac ? event.metaKey : event.ctrlKey;

        if (toggle || event.shiftKey) {
          event.preventDefault();
          event.stopPropagation();
          props.onPick(event.shiftKey ? "range" : "toggle");
        }
      }}
      // A text field inside keeps ordinary text dragging.
      {...(editing ? {} : props.dragProps)}
      // An open text item has no button of its own: a double-click edits it, a right-click opens its menu.
      onContextMenuCapture={(event) => {
        if (!isTextField(event.target)) {
          contextMenuAt(props.onContextMenu)(event);
          event.stopPropagation();
        }
      }}
      onDoubleClickCapture={(event) => {
        if (
          item.kind === "text" &&
          selected &&
          !editing &&
          !(
            event.target instanceof Element &&
            event.target.closest("a") !== null
          )
        ) {
          props.onEdit();
        }
      }}
    >
      <TagStripe item={item} />
      <Checkbox
        aria-label={item.done ? "Mark as not done" : "Mark as done"}
        checked={item.done}
        className="mt-0.5"
        onCheckedChange={props.onToggle}
        {...coach("item-check")}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        {props.example === true ? (
          <span className="bg-foreground/5 text-muted-foreground w-fit rounded-sm px-1.5 text-xs">
            Example
          </span>
        ) : null}
        {item.kind === "text" ? (
          <TextBody
            editing={editing}
            item={item}
            onContextMenu={props.onContextMenu}
            onEdit={props.onEdit}
            onEditText={props.onEditText}
            onOpenLink={props.onOpenLink}
            onSelect={props.onSelect}
            onStopEditing={props.onStopEditing}
            selected={selected}
          />
        ) : null}
        {item.kind === "image" ? (
          <ImageBody
            editing={editing}
            item={item}
            onContextMenu={props.onContextMenu}
            onDragImage={props.onDragImage}
            onEdit={props.onEdit}
            onEditNote={props.onEditNote}
            onHide={props.onHide}
            onOpen={props.onOpen}
            onSelect={props.onSelect}
            onStopEditing={props.onStopEditing}
            selected={selected}
          />
        ) : null}
        {item.kind === "file" ? (
          <FileBody
            badges={badges.fileLine}
            editing={editing}
            item={item}
            onContextMenu={props.onContextMenu}
            onDragImage={props.onDragImage}
            onEdit={props.onEdit}
            onEditNote={props.onEditNote}
            onHide={props.onHide}
            onSelect={props.onSelect}
            onStopEditing={props.onStopEditing}
            selected={selected}
          />
        ) : null}
        {selected ? (
          <Expansion
            item={item}
            onReopenWindow={props.onReopenWindow}
            onToggleStep={props.onToggleStep}
          />
        ) : null}
        <SourceRow
          badges={badges.sourceLine}
          context={item.context}
          onOpenLink={() => {
            props.onOpenLink();
          }}
        />
        {props.notSaved === undefined ? null : (
          <NotSavedLine
            name={rowName(item)}
            undo={props.notSaved.undo}
            onDiscard={props.onDiscardChanges}
            onRetry={props.onRetrySave}
          />
        )}
        {selected ? (
          // Reaches under the ⋯ column, as the badges do, and past the button's own inset, so the › ends where the Due chip does.
          <div className="-mr-9 flex min-h-6 items-center gap-2">
            <p className="text-muted-foreground min-w-0 flex-1 truncate text-xs">
              {metaText(item)}
            </p>
            <Button
              aria-label="Show details"
              className="-mr-2.75 shrink-0"
              data-details-button
              onClick={props.onShowDetails}
              size="xs"
              title={`Details (${keyText("Right", isMac)})`}
              variant="quiet"
            >
              Details
              <HugeiconsIcon data-icon="inline-end" icon={ArrowRight01Icon} />
            </Button>
          </div>
        ) : null}
      </div>
      <span
        className={cn(
          "-my-0.5 shrink-0",
          selected || copied
            ? "opacity-100"
            : "opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
        )}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              aria-label={copied ? "Copied" : "More"}
              onClick={(event) => {
                const box = event.currentTarget.getBoundingClientRect();

                props.onContextMenu({
                  align: "end",
                  height: box.height,
                  width: box.width,
                  x: box.left,
                  y: box.top,
                });
              }}
              size="icon-xs"
              variant="ghost"
            >
              <HugeiconsIcon icon={copied ? Tick02Icon : MoreHorizontalIcon} />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="left">
            {copied ? "Copied" : "More"}
          </TooltipContent>
        </Tooltip>
      </span>
    </li>
  );
};
