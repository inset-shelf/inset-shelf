import {
  Cancel01Icon,
  File01Icon,
  ImageNotFound01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import { attachmentIn, attachmentName, hasWords } from "@shared/entry";
import { shownFolder, shownPath } from "@shared/file-origin";
import { fileSizeText } from "@shared/format";
import { insetUrl } from "@shared/inset-url";
import { ATTACHMENTS_MAX } from "@shared/shelf";
import type {
  AttachedFile,
  AttachedImage,
  Attachment,
  AttachmentId,
  ShelfItem,
} from "@shared/shelf";
import { useState } from "react";
import type { DragEvent, KeyboardEvent, MouseEvent, PointerEvent } from "react";

import {
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { tooltipText, Truncated } from "@/shared/clamp";

import type { RowList } from "./row-parts";

// Attachments on an item: the tiles a row shows, and everything details show of them.

/** What a tile does besides being looked at; one object, so a row and details pass one prop. */
export interface AttachmentHandlers {
  /** Opens an attachment: a picture in the drawing window, `pins` with the Pin tool, and a file in its app. */
  readonly open: (attachment: Attachment, pins?: boolean) => void;
  /** A system drag of the one file: a picture with its pins drawn in, a file as itself. */
  readonly dragOut: (attachment: Attachment) => void;
}

/** Details' three ways to add one: from a file dialog, from the clipboard, as a new drawing. */
export interface AttachmentAdders {
  readonly attachFiles: () => void;
  readonly pasteImage: () => void;
  readonly newDrawing: () => void;
}

const pinCount = (count: number): string =>
  count === 1 ? "1 pin" : `${count} pins`;

const withPins = (words: string, pins: number): string =>
  pins === 0 ? words : `${words}, ${pinCount(pins)}`;

const fileLabel = (name: string, bytes: number): string =>
  `${name} · ${fileSizeText(bytes)}`;

/** The whole name, then what it is: for the tooltip and for assistive technology. */
export const attachmentLabel = (attachment: Attachment): string => {
  const name = attachmentName(attachment);

  if (attachment.kind === "file") {
    return fileLabel(name, attachment.file.bytes);
  }

  const what = attachment.scene?.base === null ? "Drawing" : "Picture";

  return withPins(`${name} · ${what}`, attachment.pins.length);
};

/** The folder an attachment was added from, from home as "~"; null for a picture captured, pasted or drawn here. */
export const attachmentFolder = (
  attachment: Attachment,
  home: string | null
): string | null =>
  attachment.origin === undefined ? null : shownFolder(attachment.origin, home);

/** A tile's name for assistive technology: what it is, then the folder it came from. */
const tileLabel = (attachment: Attachment, home: string | null): string => {
  const folder = attachmentFolder(attachment, home);
  const label = attachmentLabel(attachment);

  return folder === null ? label : `${label}, from ${folder}`;
};

/** A tile's tooltip: its whole name, the folder it came from, then what a click does. */
const tileTip = (
  attachment: Attachment,
  home: string | null,
  click: string | null
): string => {
  const folder = attachmentFolder(attachment, home);

  return tooltipText(
    [
      attachmentLabel(attachment),
      folder === null ? null : `From ${folder}`,
      click,
    ]
      .filter((line) => line !== null)
      .join("\n")
  );
};

/** What a tile draws: a picture, or a file by its name. */
type Face =
  | Pick<AttachedImage, "image" | "kind">
  | Pick<AttachedFile, "file" | "kind">;

/** An extension is a few letters or digits: what follows the last dot of "export.backup-before-the-move" is part of the name. */
const EXTENSION = /^[\p{L}\p{N}]{1,5}$/u;

/** A file's name and its extension apart; the extension is "" when it has none. */
const splitName = (
  name: string
): { readonly base: string; readonly extension: string } => {
  const dot = name.lastIndexOf(".");
  const extension = name.slice(dot + 1);

  return dot <= 0 || !EXTENSION.test(extension)
    ? { base: name, extension: "" }
    : { base: name.slice(0, dot), extension };
};

/** What a row's small tile calls a file, in capitals: its extension up to four letters, else "file". */
const extensionOf = (name: string): string => {
  const { extension } = splitName(name);

  return extension.length > 0 && extension.length <= 4 ? extension : "file";
};

/** About how many letters of a name fit on one line of a details tile. */
const TILE_LINE = 10;

const TILE =
  "bg-muted after:ring-foreground/10 relative flex shrink-0 flex-col items-center justify-center overflow-hidden rounded-md after:pointer-events-none after:absolute after:inset-0 after:rounded-md after:ring-1 after:ring-inset";

/** A file tile's words: its name on two lines in details, its extension in a row; "Missing" for a picture that is gone, where there is room. */
const TileWords = ({
  large,
  missing,
  name,
}: {
  readonly name: string;
  readonly large: boolean;
  readonly missing: boolean;
}) => {
  if (missing) {
    return large ? (
      <span className="text-xs leading-tight">Missing</span>
    ) : null;
  }

  const { base, extension } = splitName(name);

  // A name that fits shows on one line; a longer one cuts its own name and keeps the extension whole, on a line of its own.
  if (large && (name.length <= TILE_LINE || extension === "")) {
    return (
      <Truncated
        className="w-full text-center text-xs leading-tight break-words"
        lines={2}
        text={name}
      />
    );
  }

  return large ? (
    <span className="flex w-full min-w-0 flex-col items-center text-xs leading-tight">
      <Truncated className="max-w-full" text={base} tooltip={name} />
      <Truncated className="max-w-full" text={`.${extension}`} tooltip={name} />
    </span>
  ) : (
    <Truncated
      className="w-full text-center text-xs leading-tight font-medium uppercase"
      text={extensionOf(name)}
      tooltip={name}
    />
  );
};

/**
 * What a tile shows: an attached picture, cut to the square, or a file's
 * icon with its extension (in a row) or its name on two lines (in
 * details). A picture whose file is gone shows that it is missing.
 */
export const TileFace = ({
  face,
  large,
}: {
  readonly face: Face;
  readonly large: boolean;
}) => {
  const [missing, setMissing] = useState(false);

  if (face.kind === "image" && !missing) {
    return (
      <img
        alt=""
        className="size-full object-cover"
        draggable={false}
        onError={() => {
          setMissing(true);
        }}
        src={insetUrl.attachment(face.image.file)}
      />
    );
  }

  const name = face.kind === "file" ? face.file.name : "";

  return (
    <span
      className="text-muted-foreground flex w-full min-w-0 flex-col items-center gap-0.5 px-1"
      data-missing={missing ? "" : undefined}
    >
      <HugeiconsIcon
        className="shrink-0"
        icon={missing ? ImageNotFound01Icon : File01Icon}
        size={large ? 18 : 14}
      />
      <TileWords large={large} missing={missing} name={name} />
    </span>
  );
};

/** A tile as a square of the given size, for a row (40 px) or details (64 px). */
export const AttachmentTile = ({
  className,
  face,
  large = false,
}: {
  readonly face: Face;
  readonly large?: boolean;
  readonly className?: string;
}) => (
  <span className={cn(TILE, large ? "size-16" : "size-10", className)}>
    <TileFace face={face} large={large} />
  </span>
);

/** Starts the system drag of one file, not the card's move within the shelf. */
const dragOutOf =
  (dragOut: () => void) =>
  (event: MouseEvent): void => {
    event.preventDefault();
    event.stopPropagation();
    dragOut();
  };

/** The buttons whose press became a drag out: Chromium still sends them the click when the mouse comes up over them. */
const draggedOut = new WeakSet<Element>();

/** A button that does `open` on a click and drags out as a file; a press that became a drag never opens. */
export const opensOrDragsOut = (
  open: () => void,
  dragStart: (event: DragEvent) => void
) => ({
  onClick: (event: MouseEvent) => {
    // Return and Space click without a press (detail 0): they open even right after a drag.
    if (event.detail === 0 || !draggedOut.has(event.currentTarget)) {
      open();
    }
  },
  onDragStart: (event: DragEvent) => {
    draggedOut.add(event.currentTarget);
    dragStart(event);
  },
  onPointerDown: (event: PointerEvent) => {
    draggedOut.delete(event.currentTarget);
  },
});

/** What a tile says it does, under its name. */
const TILE_HINT = "Double-click to open, or drag into another app";

/**
 * A tile: a click selects it, a double-click opens it, and it drags out as a
 * file. Return and Space click without a press (detail 0) and open it; a
 * press that became a drag never opens.
 */
const selectsOrOpens = ({
  dragStart,
  open,
  select,
}: {
  readonly select: () => void;
  readonly open: () => void;
  readonly dragStart: (event: DragEvent) => void;
}) => ({
  ...opensOrDragsOut(open, dragStart),
  onClick: (event: MouseEvent) => {
    if (event.detail === 0) {
      open();
    } else if (!draggedOut.has(event.currentTarget)) {
      select();
    }
  },
  onDoubleClick: (event: MouseEvent) => {
    if (!draggedOut.has(event.currentTarget)) {
      open();
    }
  },
});

/** The ring of the selected tile, a picture's or a file's alike. */
const SELECTED = "aria-[current=true]:ring-primary aria-[current=true]:ring-2";

/**
 * A row's first attachments as small tiles, and "+N" for the rest, which
 * opens details. A click on a tile selects it, and the row; a double-click
 * opens it, a picture large and a file in its app. Each drags out as a file.
 * A tile answers the row's keys and is no stop of its own for Tab, as the
 * row's picture. A right-click opens the item's menu, as anywhere on the
 * card. Its tooltip names the folder it came from; the row's line keeps the
 * entry's.
 */
interface StripProps {
  readonly attachments: readonly Attachment[];
  readonly home: string | null;
  /** Null for an item without attachments: the row shows nothing for them. */
  readonly strip: RowList | null;
  readonly handlers: AttachmentHandlers;
  readonly onSelect: () => void;
  readonly onMore: () => void;
}

export const AttachmentStrip = ({ strip, ...props }: StripProps) =>
  strip === null ? null : <OpenStrip {...props} strip={strip} />;

/** The strip of an open row, which holds the selected tile until the row closes. */
const OpenStrip = ({
  attachments,
  handlers,
  home,
  onMore,
  onSelect,
  strip,
}: Omit<StripProps, "strip"> & { readonly strip: RowList }) => {
  const [selected, setSelected] = useState<AttachmentId | null>(null);

  return (
    <ul
      aria-label="Attachments"
      className="flex min-w-0 items-center gap-1.5"
      data-attachment-strip
    >
      {attachments.slice(0, strip.shown).map((attachment) => (
        <li className="shrink-0" key={attachment.id}>
          <button
            aria-current={attachment.id === selected ? "true" : undefined}
            aria-label={tileLabel(attachment, home)}
            className={cn(
              "focus-visible:ring-ring/50 block cursor-grab rounded-md outline-none focus-visible:ring-3 active:cursor-grabbing",
              SELECTED
            )}
            data-row-keys
            data-row-tile
            draggable
            {...selectsOrOpens({
              dragStart: dragOutOf(() => {
                handlers.dragOut(attachment);
              }),
              open: () => {
                handlers.open(attachment);
              },
              select: () => {
                setSelected(attachment.id);
                onSelect();
              },
            })}
            tabIndex={-1}
            title={tileTip(attachment, home, TILE_HINT)}
            type="button"
          >
            <AttachmentTile face={attachment} />
          </button>
        </li>
      ))}
      {strip.more === 0 ? null : (
        <li className="shrink-0">
          <Button
            aria-label={`${strip.more} more ${strip.more === 1 ? "attachment" : "attachments"} in details`}
            // Its words start one gap after the last tile: the button's own inset lies in that gap.
            className="-ml-1"
            data-row-keys
            onClick={onMore}
            size="count"
            tabIndex={-1}
            variant="quiet"
          >
            +{strip.more}
          </Button>
        </li>
      )}
    </ul>
  );
};

/** The tile the app is moving the keyboard to itself: its name stays closed, since the user didn't go there. */
const movedByApp = new WeakSet<HTMLElement>();

/** After ⌫ the keyboard goes to the next tile, or the one before when the last went. */
const focusAfterRemoval = (tile: HTMLElement): void => {
  const entry = tile.closest("li");

  const next = (
    entry?.nextElementSibling ?? entry?.previousElementSibling
  )?.querySelector<HTMLElement>("[data-tile]");

  if (next === null || next === undefined) {
    return;
  }

  movedByApp.add(next);
  next.focus();
  movedByApp.delete(next);
};

/** Whether details offer to remove an attachment: an entry with no words keeps its last one, since it would hold nothing. */
const removable = (item: ShelfItem): boolean =>
  hasWords(item) || item.attachments.length > 1;

/** The entry's pictures with pins, in its order. */
const pinnedPictures = (item: ShelfItem): AttachedImage[] =>
  item.attachments.filter(
    (attachment): attachment is AttachedImage =>
      attachment.kind === "image" && attachment.pins.length > 0
  );

/** The tile selected in details: the one picked, else the first picture with pins, so its labels show; none while nothing is picked and no picture has pins. A picked tile that was removed counts as none picked. */
export const selectedAttachment = (
  item: ShelfItem,
  picked: AttachmentId | null
): Attachment | null =>
  (picked === null ? null : attachmentIn(item, picked)) ??
  pinnedPictures(item)[0] ??
  null;

/** The picture whose pin labels details show: the selected one when it has pins, else the entry's first with pins. */
export const labelledPicture = (
  item: ShelfItem,
  selected: Attachment | null
): AttachedImage | null =>
  selected?.kind === "image" && selected.pins.length > 0
    ? selected
    : (pinnedPictures(item)[0] ?? null);

/** What Source names on disk, and the attachment that shows it in Finder or File Explorer. */
export interface SourceFile {
  readonly attachmentId: AttachmentId;
  /** A path from home as "~": the selected file's own, or the folder of an entry added as files. */
  readonly shown: string;
}

/**
 * The file Source names: the selected tile's, by its own path, when it came
 * from one; else the entry's, the folder an entry added as files came from,
 * as its row's line says (row-parts.ts rowSource); null for neither.
 */
export const sourceFile = (
  item: ShelfItem,
  selected: Attachment | null,
  home: string | null
): SourceFile | null => {
  if (selected?.origin !== undefined) {
    return {
      attachmentId: selected.id,
      shown: shownPath(selected.origin, home),
    };
  }

  const [first] = item.attachments;

  return item.via !== "file" || first?.origin === undefined
    ? null
    : { attachmentId: first.id, shown: shownFolder(first.origin, home) };
};

/**
 * Everything attached to an entry, as larger tiles that wrap. A click or the
 * keyboard selects a tile; a double-click or Return opens it, a picture in
 * the drawing window and a file in its app; each drags out as a file. ⌫ or
 * the ×, which shows on hover or once the keyboard is on the tile, removes
 * one the entry can do without.
 */
export const AttachmentGrid = ({
  active,
  handlers,
  home,
  item,
  onPick,
}: {
  readonly item: ShelfItem;
  readonly home: string | null;
  /** The selected tile, outlined. */
  readonly active: AttachmentId | null;
  /** A tile got the keyboard or a click. */
  readonly onPick: (attachment: Attachment) => void;
  readonly handlers: {
    readonly open: (attachment: Attachment) => void;
    readonly dragOut: (attachment: Attachment) => void;
    readonly remove: (attachment: Attachment) => void;
  };
}) => (
  // Each tile keeps a 4 px margin inside its button, where its remove badge sits on the corner.
  <ul className="-m-1 flex flex-wrap" data-attachment-grid>
    {item.attachments.map((attachment) => {
      const canRemove = removable(item);

      const remove = (event: KeyboardEvent | MouseEvent): void => {
        event.preventDefault();
        event.stopPropagation();
        handlers.remove(attachment);
      };

      return (
        <li className="group/tile relative shrink-0" key={attachment.id}>
          {/* The whole name shows on hover and once the user moves the keyboard onto the tile. */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                aria-current={attachment.id === active ? "true" : undefined}
                aria-label={tileLabel(attachment, home)}
                className={cn(
                  "focus-visible:ring-ring/50 block cursor-pointer rounded-lg p-1 outline-none hover:opacity-85 focus-visible:ring-3",
                  SELECTED
                )}
                data-tile
                draggable
                {...selectsOrOpens({
                  dragStart: dragOutOf(() => {
                    handlers.dragOut(attachment);
                  }),
                  open: () => {
                    handlers.open(attachment);
                  },
                  select: () => {
                    onPick(attachment);
                  },
                })}
                onFocus={(event) => {
                  onPick(attachment);

                  // The tooltip opens on every focus unless the event is prevented: after ⌫ it would cover Details and Add, unasked.
                  if (movedByApp.has(event.currentTarget)) {
                    event.preventDefault();
                  }
                }}
                onKeyDown={(event) => {
                  if (
                    canRemove &&
                    (event.key === "Backspace" || event.key === "Delete")
                  ) {
                    focusAfterRemoval(event.currentTarget);
                    remove(event);
                  }
                }}
                type="button"
              >
                <AttachmentTile face={attachment} large />
              </button>
            </TooltipTrigger>
            <TooltipContent
              className="max-w-[calc(100vw-1rem)]"
              collisionPadding={8}
              side="bottom"
            >
              {/* A long word wraps rather than run past the window. */}
              <span className="min-w-0 [overflow-wrap:anywhere] whitespace-pre-line">
                {tileTip(attachment, home, "Double-click to open")}
              </span>
            </TooltipContent>
          </Tooltip>
          {canRemove ? (
            // On the tile's corner, clear of a file's icon and a picture's middle.
            <span className="absolute top-0 right-0 flex opacity-0 group-focus-within/tile:opacity-100 group-hover/tile:opacity-100">
              <Button
                aria-label={`Remove ${tooltipText(attachmentName(attachment))}`}
                onClick={remove}
                size="icon-badge"
                variant="overlay-badge"
              >
                <HugeiconsIcon icon={Cancel01Icon} />
              </Button>
            </span>
          ) : null}
        </li>
      );
    })}
  </ul>
);

/** How many an entry holds of the most it can be given: "3/12". One from an older shelf that holds more shows its count alone. */
export const AttachmentCount = ({ count }: { readonly count: number }) => (
  <span className="text-muted-foreground text-xs tabular-nums">
    {count > ATTACHMENTS_MAX ? count : `${count}/${ATTACHMENTS_MAX}`}
  </span>
);

/** The Add menu's entries for attachments; at the cap they are off, under a line that says why. */
export const AttachMenuItems = ({
  adders,
  count,
}: {
  readonly adders: AttachmentAdders;
  readonly count: number;
}) => {
  const full = count >= ATTACHMENTS_MAX;

  return (
    <>
      <DropdownMenuSeparator />
      {full ? (
        <DropdownMenuLabel>
          {ATTACHMENTS_MAX} attachments, the most an item holds
        </DropdownMenuLabel>
      ) : null}
      <DropdownMenuItem
        disabled={full}
        onSelect={() => {
          adders.attachFiles();
        }}
      >
        Attach Files…
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={full}
        onSelect={() => {
          adders.pasteImage();
        }}
        shortcut="CommandOrControl+V"
      >
        Paste Image
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={full}
        onSelect={() => {
          adders.newDrawing();
        }}
      >
        New Drawing…
      </DropdownMenuItem>
    </>
  );
};
