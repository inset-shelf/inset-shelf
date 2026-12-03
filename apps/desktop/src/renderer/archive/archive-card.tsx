import {
  ArchiveArrowUpIcon,
  MoreHorizontalIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import { isCodeCapture } from "@shared/code-editors";
import { tagHex } from "@shared/colors";
import { entryName, hasWords } from "@shared/entry";
import type { ShelfItem, WindowRef } from "@shared/shelf";
import { use } from "react";
import type { MouseEvent, ReactNode } from "react";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { TileFace, attachmentLabel } from "@/shelf/attachment-strip";
import { cardClick, opensCard } from "@/shelf/card-click";
import {
  AttachmentList,
  CARD,
  Expansion,
  PinnedImage,
} from "@/shelf/item-card";
import { Badge, metaBadges } from "@/shelf/item-meta";
import {
  BadgeLine,
  HomeFolder,
  LinkList,
  PICTURE_CHIP,
  PREVIEW_FRAME,
  PREVIEW_ROOM,
  SourceRow,
  TagStripe,
  WindowFace,
  windowLabel,
} from "@/shelf/item-row";
import { KnownEditors } from "@/shelf/known-editors";
import { CODE_BLOCK, Markdown } from "@/shelf/markdown";
import { DONE, WORDS } from "@/shelf/row-look";
import { rowParts, rowSource } from "@/shelf/row-parts";
import type { RowPreview } from "@/shelf/row-parts";

const ARCHIVE_TIME = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});

/** Where the pointer or the ⋯ button opens a card's menu. */
export interface MenuPoint {
  readonly x: number;
  readonly y: number;
  readonly align: "start" | "end";
}

/**
 * The part of a card that opens and closes it. Closed it is one button;
 * open it is a focusable box, so the links and buttons in it are not inside
 * another button. A click on it closes it again, unless it lands on a link
 * or a button, or ends a text selection.
 */
const Toggle = ({
  children,
  className,
  onToggle,
  open,
}: {
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly className?: string;
  readonly children: ReactNode;
}) => {
  const base = cn(
    "focus-visible:ring-ring/50 rounded-sm text-left outline-none focus-visible:ring-3",
    className
  );

  if (!open) {
    return (
      <button
        aria-expanded={false}
        className={base}
        data-archive-toggle
        onClick={onToggle}
        type="button"
      >
        {children}
      </button>
    );
  }

  return (
    <div
      className={base}
      data-archive-open
      data-archive-toggle
      onClickCapture={(event: MouseEvent) => {
        const inside =
          event.target instanceof Element &&
          event.target.closest("a, button") !== null;

        if (!inside && (window.getSelection()?.isCollapsed ?? true)) {
          onToggle();
        }
      }}
      onKeyDownCapture={(event) => {
        if (event.key === "Enter" && event.target === event.currentTarget) {
          event.preventDefault();
          onToggle();
        }
      }}
      tabIndex={-1}
    >
      {children}
    </div>
  );
};

/** Room at the top right of an open card's first words, which wrap around Restore and ⋯ over its corner. */
const ActionsRoom = () => (
  <span aria-hidden="true" className="float-right h-6 w-14" />
);

/**
 * An entry's words, two lines while the card is closed and whole once it is
 * open. An entry without words shows its name dimmed in their place.
 */
const Words = ({
  item,
  onOpenLink,
  open,
}: {
  readonly item: ShelfItem;
  readonly open: boolean;
  readonly onOpenLink: (url?: string) => void;
}) => {
  const code = isCodeCapture(item, use(KnownEditors));

  if (!hasWords(item)) {
    return (
      <span
        className={cn(
          "text-muted-foreground block break-words",
          !open && "line-clamp-2"
        )}
      >
        {entryName(item)}
      </span>
    );
  }

  if (!open) {
    return (
      <Markdown
        className="line-clamp-2"
        code={code}
        interactive={false}
        onOpenLink={onOpenLink}
        text={item.text}
      />
    );
  }

  return code ? (
    <div className={cn(CODE_BLOCK, "py-1.5")}>
      <code>{item.text}</code>
    </div>
  ) : (
    <Markdown interactive onOpenLink={onOpenLink} text={item.text} />
  );
};

/**
 * A closed card's picture at its trailing end, as the shelf's closed row
 * shows it (row-parts.ts RowPreview): a click opens the card. It names what
 * the entry holds, so the rest of its attachments are there to hover too.
 */
const Preview = ({
  item,
  onToggle,
  preview,
}: {
  readonly item: ShelfItem;
  readonly preview: RowPreview;
  readonly onToggle: () => void;
}) => {
  const label =
    preview.kind === "attachment"
      ? attachmentLabel(preview.attachment)
      : windowLabel(preview.window);

  return (
    <button
      aria-label={label}
      className={PREVIEW_FRAME}
      data-archive-preview
      onClick={onToggle}
      tabIndex={-1}
      title={
        preview.kind === "attachment"
          ? item.attachments.map(attachmentLabel).join("\n")
          : label
      }
      type="button"
    >
      {preview.kind === "attachment" ? (
        <TileFace face={preview.attachment} large={false} />
      ) : (
        <WindowFace window={preview.window} />
      )}
      {preview.more === 0 ? null : (
        <span
          className={cn(
            PICTURE_CHIP,
            "absolute right-0.5 bottom-0.5 px-1 text-xs font-medium tabular-nums"
          )}
        >
          +{preview.more}
        </span>
      )}
    </button>
  );
};

/** The card's own line: the section it came from and when it was archived. */
const metaLine = (item: ShelfItem, sectionName: string): string => {
  const date = new Date(item.archivedAt ?? "");

  return Number.isNaN(date.getTime())
    ? `From ${sectionName}`
    : `From ${sectionName} · ${ARCHIVE_TIME.format(date)}`;
};

/**
 * An archived entry in the shelf's row look, to read and restore: its colour
 * stripe, its words, its picture at the end, where it came from or what it
 * is, and its badges. A click opens it whole, with its picture large, its
 * other attachments, its description, steps, linked windows and links.
 * Nothing on it can be edited, ticked, opened or removed, so a done entry
 * says so with a badge instead of the shelf's checkbox. Restore and ⋯ float
 * over its top corner on hover and focus, as the shelf shows its ⋯, and stay
 * while it is open.
 */
export const ArchiveCard = ({
  copied,
  item,
  now,
  onMenu,
  onOpenLink,
  onReopenWindow,
  onRestore,
  onToggle,
  open,
  sectionName,
}: {
  readonly item: ShelfItem;
  readonly sectionName: string;
  readonly open: boolean;
  readonly copied: boolean;
  /** Today, for the Due chip. */
  readonly now: Date;
  readonly onToggle: () => void;
  readonly onRestore: () => void;
  readonly onMenu: (point: MenuPoint) => void;
  readonly onOpenLink: (url?: string) => void;
  readonly onReopenWindow: (window: WindowRef) => void;
}) => {
  const parts = rowParts(item, open);
  const { preview } = parts;
  const home = use(HomeFolder);
  const badges = metaBadges(item, now, open);

  return (
    <li
      className={cn(
        CARD,
        // The stripe sits inside the left edge, so the words keep the same 12 px from it as from the other edges.
        tagHex(item) !== null && "pl-3.75",
        preview !== null && PREVIEW_ROOM,
        open
          ? "border-primary"
          : "border-foreground/10 hover:border-foreground/20 focus-within:border-foreground/20"
      )}
      data-archive-item={item.id}
      // A click anywhere on a closed card opens it, as on its words.
      onClickCapture={(event) => {
        if (opensCard(cardClick(event, !open))) {
          onToggle();
        }
      }}
      // A right-click anywhere on the card, its buttons too, opens its menu at the pointer.
      onContextMenuCapture={(event) => {
        event.preventDefault();
        onMenu({ align: "start", x: event.clientX, y: event.clientY });
      }}
    >
      <TagStripe item={item} />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <Toggle
          className={cn(WORDS, item.done && DONE)}
          onToggle={onToggle}
          open={open}
        >
          {open ? <ActionsRoom /> : null}
          <Words item={item} onOpenLink={onOpenLink} open={open} />
          {parts.picture === null ? null : (
            <PinnedImage picture={parts.picture} />
          )}
          <AttachmentList attachments={parts.tiles} />
        </Toggle>
        {open ? (
          <Expansion
            item={item}
            onReopenWindow={onReopenWindow}
            picture={parts.picture}
          />
        ) : null}
        {open && item.links.length > 0 ? (
          <LinkList
            links={item.links}
            onOpenLink={onOpenLink}
            sourceUrl={item.context?.url ?? null}
          />
        ) : null}
        <SourceRow
          badges={[]}
          onOpenLink={() => {
            onOpenLink();
          }}
          reach={false}
          source={rowSource(item, home)}
        />
        <BadgeLine
          badges={
            item.done
              ? [
                  <Badge icon={Tick02Icon} key="done" label="Done">
                    Done
                  </Badge>,
                  ...badges,
                ]
              : badges
          }
          reach={false}
        >
          <p
            className="text-muted-foreground min-w-0 flex-1 truncate text-xs"
            data-archive-meta
          >
            {metaLine(item, sectionName)}
          </p>
        </BadgeLine>
      </div>
      {preview === null ? null : (
        <>
          {/* The words keep clear of the picture at the card's end. */}
          <span
            aria-hidden="true"
            className="w-[calc(var(--preview)-0.75rem)] shrink-0"
          />
          <Preview item={item} onToggle={onToggle} preview={preview} />
        </>
      )}
      <div
        className={cn(
          "bg-background ring-foreground/10 absolute top-2 right-2 flex gap-0.5 rounded-md p-0.5 shadow-xs ring-1",
          open || copied
            ? "opacity-100"
            : "opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
        )}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              aria-label="Restore"
              onClick={onRestore}
              size="icon-xs"
              variant="ghost"
            >
              <HugeiconsIcon icon={ArchiveArrowUpIcon} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Restore</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              aria-label={copied ? "Copied" : "More"}
              data-archive-more
              onClick={(event) => {
                const box = event.currentTarget.getBoundingClientRect();

                onMenu({ align: "end", x: box.right, y: box.bottom });
              }}
              size="icon-xs"
              variant="ghost"
            >
              <HugeiconsIcon icon={copied ? Tick02Icon : MoreHorizontalIcon} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{copied ? "Copied" : "More"}</TooltipContent>
        </Tooltip>
      </div>
    </li>
  );
};
