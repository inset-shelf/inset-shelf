import {
  Attachment01Icon,
  Cancel01Icon,
  ClipboardIcon,
  File01Icon,
  ImageNotFound01Icon,
  PaintBrush01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import { insetUrl } from "@shared/inset-url";
import { ATTACHMENTS_MAX, attachmentName } from "@shared/shelf";
import type {
  AttachedFile,
  AttachedImage,
  Attachment,
  FileItem,
  ImageItem,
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

import { fileSizeText } from "./format";
import type { RowList } from "./row-parts";

// Attachments on an item: the tiles a row shows, and everything details show of them.

/** What a tile does besides being looked at; one object, so a row and details pass one prop. */
export interface AttachmentHandlers {
  /** Opens an attached picture in the drawing window; `pins` with the Pin tool. */
  readonly open: (attachment: AttachedImage, pins?: boolean) => void;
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

/** One tile in details: the entry's own picture or file, first, then each attachment. */
export type GridTile =
  | { readonly kind: "own"; readonly item: ImageItem | FileItem }
  | { readonly kind: "attachment"; readonly attachment: Attachment };

/** The own tile's key; an attachment's is its id. */
export const OWN_TILE = "own";

export const tileKey = (tile: GridTile): string =>
  tile.kind === "own" ? OWN_TILE : tile.attachment.id;

const tileLabel = (tile: GridTile): string => {
  if (tile.kind === "attachment") {
    return attachmentLabel(tile.attachment);
  }

  const { item } = tile;

  return item.kind === "file"
    ? fileLabel(item.file.name, item.file.bytes)
    : withPins("This entry's picture", item.pins.length);
};

/** What a tile draws: a picture, or a file by its name. */
type Face =
  | Pick<AttachedImage, "image" | "kind">
  | Pick<AttachedFile, "file" | "kind">;

const faceOf = (tile: GridTile): Face =>
  tile.kind === "own" ? tile.item : tile.attachment;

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

/**
 * A row's first attachments as small tiles, and "+N" for the rest, which
 * opens details. A picture's tile opens it large on a click, as in details,
 * and a file's selects the row; each drags out as a file. A tile answers
 * the row's keys and is no stop of its own for Tab, as the row's picture.
 * A right-click opens the item's menu, as anywhere on the card.
 */
export const AttachmentStrip = ({
  attachments,
  handlers,
  onMore,
  onSelect,
  strip,
}: {
  readonly attachments: readonly Attachment[];
  /** Null for an item without attachments: the row shows nothing for them. */
  readonly strip: RowList | null;
  readonly handlers: AttachmentHandlers;
  readonly onSelect: () => void;
  readonly onMore: () => void;
}) =>
  strip === null ? null : (
    <ul
      aria-label="Attachments"
      className="flex min-w-0 items-center gap-1.5"
      data-attachment-strip
    >
      {attachments.slice(0, strip.shown).map((attachment) => (
        <li className="shrink-0" key={attachment.id}>
          <button
            aria-label={attachmentLabel(attachment)}
            className="focus-visible:ring-ring/50 block cursor-grab rounded-md outline-none focus-visible:ring-3 active:cursor-grabbing"
            data-row-keys
            draggable
            {...opensOrDragsOut(
              attachment.kind === "image"
                ? () => {
                    onSelect();
                    handlers.open(attachment);
                  }
                : onSelect,
              dragOutOf(() => {
                handlers.dragOut(attachment);
              })
            )}
            tabIndex={-1}
            title={tooltipText(
              attachment.kind === "image"
                ? `${attachmentLabel(attachment)}\nClick to open, or drag into another app`
                : attachmentLabel(attachment)
            )}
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

/**
 * The entry's own picture or file, then every attachment, as larger tiles
 * that wrap. A picture opens on a click; a file only drags out. ⌫ or the ×,
 * which shows on hover or once the keyboard is on the tile, removes an
 * attachment; the own tile is the entry itself, so it has neither.
 */
export const AttachmentGrid = ({
  active,
  handlers,
  onPick,
  tiles,
}: {
  readonly tiles: readonly GridTile[];
  /** The tile whose pin labels show under the tiles, marked as picked. */
  readonly active: string | null;
  /** A tile got the keyboard or a click. */
  readonly onPick: (tile: GridTile) => void;
  readonly handlers: {
    readonly open: (tile: GridTile) => void;
    readonly dragOut: (tile: GridTile) => void;
    readonly remove: (attachment: Attachment) => void;
  };
}) => (
  // Each tile keeps a 4 px margin inside its button, where its remove badge sits on the corner.
  <ul className="-m-1 flex flex-wrap" data-attachment-grid>
    {tiles.map((tile) => {
      const label = tileLabel(tile);
      const face = faceOf(tile);
      const key = tileKey(tile);

      const remove = (event: KeyboardEvent | MouseEvent): void => {
        if (tile.kind === "attachment") {
          event.preventDefault();
          event.stopPropagation();
          handlers.remove(tile.attachment);
        }
      };

      return (
        <li className="group/tile relative shrink-0" key={key}>
          {/* The whole name shows on hover and once the user moves the keyboard onto the tile. */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                aria-label={label}
                className={cn(
                  "focus-visible:ring-ring/50 block rounded-lg p-1 outline-none focus-visible:ring-3",
                  key === active && "ring-primary ring-2",
                  face.kind === "image"
                    ? "cursor-pointer hover:opacity-85"
                    : "cursor-grab active:cursor-grabbing"
                )}
                data-tile
                draggable
                {...opensOrDragsOut(
                  () => {
                    if (face.kind === "image") {
                      handlers.open(tile);
                    }
                  },
                  dragOutOf(() => {
                    handlers.dragOut(tile);
                  })
                )}
                onFocus={(event) => {
                  onPick(tile);

                  // The tooltip opens on every focus unless the event is prevented: after ⌫ it would cover Details and Add, unasked.
                  if (movedByApp.has(event.currentTarget)) {
                    event.preventDefault();
                  }
                }}
                onKeyDown={(event) => {
                  if (
                    tile.kind === "attachment" &&
                    (event.key === "Backspace" || event.key === "Delete")
                  ) {
                    focusAfterRemoval(event.currentTarget);
                    remove(event);
                  }
                }}
                type="button"
              >
                <AttachmentTile face={face} large />
              </button>
            </TooltipTrigger>
            <TooltipContent
              className="max-w-[calc(100vw-1rem)]"
              collisionPadding={8}
              side="bottom"
            >
              {/* A long word wraps rather than run past the window. */}
              <span className="min-w-0 [overflow-wrap:anywhere] whitespace-pre-line">
                {tooltipText(
                  face.kind === "image" ? `${label}\nClick to open` : label
                )}
              </span>
            </TooltipContent>
          </Tooltip>
          {tile.kind === "attachment" ? (
            // On the tile's corner, clear of a file's icon and a picture's middle.
            <span className="absolute top-0 right-0 flex opacity-0 group-focus-within/tile:opacity-100 group-hover/tile:opacity-100">
              <Button
                aria-label={`Remove ${tooltipText(attachmentName(tile.attachment))}`}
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

/** How many an item holds of the most it can: "3/12". */
export const AttachmentCount = ({ count }: { readonly count: number }) => (
  <span className="text-muted-foreground text-xs tabular-nums">
    {count}/{ATTACHMENTS_MAX}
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
        <HugeiconsIcon icon={Attachment01Icon} />
        Attach Files…
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={full}
        onSelect={() => {
          adders.pasteImage();
        }}
        shortcut="CommandOrControl+V"
      >
        <HugeiconsIcon icon={ClipboardIcon} />
        Paste Image
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={full}
        onSelect={() => {
          adders.newDrawing();
        }}
      >
        <HugeiconsIcon icon={PaintBrush01Icon} />
        New Drawing…
      </DropdownMenuItem>
    </>
  );
};
