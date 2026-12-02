import {
  ArchiveArrowUpIcon,
  File01Icon,
  MoreHorizontalIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import { isCodeCapture } from "@shared/code-editors";
import { tagHex } from "@shared/colors";
import { itemText } from "@shared/shelf";
import type {
  FileItem,
  ImageItem,
  ShelfItem,
  TextItem,
  WindowRef,
} from "@shared/shelf";
import type { MouseEvent, ReactNode } from "react";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  BadgeLine,
  CARD,
  Expansion,
  KIND_LABEL,
  LinkList,
  PICTURE_FRAME,
  PinnedImage,
  SourceRow,
  TagStripe,
} from "@/shelf/item-card";
import { Badge, metaBadges } from "@/shelf/item-meta";
import { CODE_BLOCK, Markdown } from "@/shelf/markdown";

const ARCHIVE_TIME = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});

/** What an item is called: its words, or its title when it has one. */
export const cardName = (item: ShelfItem): string =>
  item.kind === "text" ? item.text : (item.title ?? itemText(item));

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

const TextBody = ({
  item,
  onOpenLink,
  open,
}: {
  readonly item: TextItem;
  readonly open: boolean;
  readonly onOpenLink: (url?: string) => void;
}) => {
  const code = isCodeCapture(item);

  if (!open) {
    return (
      <Markdown
        className="line-clamp-2 text-sm leading-snug break-words"
        code={code}
        interactive={false}
        onOpenLink={onOpenLink}
        text={item.text}
      />
    );
  }

  return (
    <>
      <ActionsRoom />
      {code ? (
        <div className={cn(CODE_BLOCK, "py-1.5")}>
          <code>{item.text}</code>
        </div>
      ) : (
        <Markdown
          className="text-sm leading-snug break-words"
          interactive
          onOpenLink={onOpenLink}
          text={item.text}
        />
      )}
      {item.links.length > 0 ? (
        <LinkList links={item.links} onOpenLink={onOpenLink} />
      ) : null}
    </>
  );
};

/** A thumbnail beside its caption, or open, the picture at full width with its title and note. */
const ImageBody = ({
  item,
  open,
}: {
  readonly item: ImageItem;
  readonly open: boolean;
}) => {
  if (!open) {
    return (
      <span className="flex gap-2.5 text-sm leading-snug break-words">
        <span className={cn(PICTURE_FRAME, "w-24")}>
          <PinnedImage compact item={item} />
        </span>
        {item.title === null ? (
          <span
            className={cn(
              "line-clamp-2 min-w-0",
              item.note === "" && "text-muted-foreground"
            )}
          >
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
      </span>
    );
  }

  return (
    <span className="flex flex-col gap-2.5 text-sm leading-snug break-words">
      <span className={cn(PICTURE_FRAME, "w-full")}>
        <PinnedImage compact={false} item={item} />
      </span>
      {item.title === null ? null : (
        <span className="font-medium">{item.title}</span>
      )}
      {item.note === "" ? null : (
        <span
          className={cn(
            "whitespace-pre-wrap",
            item.title !== null && "text-muted-foreground"
          )}
        >
          {item.note}
        </span>
      )}
    </span>
  );
};

const FileBody = ({
  item,
  open,
}: {
  readonly item: FileItem;
  readonly open: boolean;
}) => (
  <span className="flex min-w-0 flex-col gap-2 text-sm leading-snug break-words">
    {item.title === null ? null : (
      <span className={cn("font-medium", !open && "line-clamp-2")}>
        {open ? <ActionsRoom /> : null}
        {item.title}
      </span>
    )}
    <span
      className={cn(
        "flex min-w-0 items-center gap-2",
        // Without a title the name is the first line, and stops short of Restore and ⋯.
        open && item.title === null && "pr-14"
      )}
    >
      <HugeiconsIcon
        className="text-muted-foreground shrink-0"
        icon={File01Icon}
        size={16}
      />
      <span className="truncate">{item.file.name}</span>
    </span>
    {item.note === "" ? null : (
      <span
        className={cn(
          "whitespace-pre-wrap",
          item.title !== null && "text-muted-foreground",
          !open && "line-clamp-2"
        )}
      >
        {item.note}
      </span>
    )}
  </span>
);

/** The card's own line: the section it came from and when it was archived. */
const metaLine = (item: ShelfItem, sectionName: string): string => {
  const date = new Date(item.archivedAt ?? "");

  return Number.isNaN(date.getTime())
    ? `From ${sectionName}`
    : `From ${sectionName} · ${ARCHIVE_TIME.format(date)}`;
};

/**
 * An archived item as the shelf shows it, to read and restore: its colour
 * stripe, its words or picture, where it came from and its badges. A click
 * opens it whole; nothing on it can be edited or checked off, so a done item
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
}) => (
  <li
    className={cn(
      CARD,
      // The stripe sits inside the left edge, so the words keep the same 12 px from it as from the other edges.
      "block p-3",
      tagHex(item) !== null && "pl-3.75",
      open
        ? "border-primary"
        : "border-foreground/10 hover:border-foreground/20 focus-within:border-foreground/20"
    )}
    data-archive-item={item.id}
    // A right-click anywhere on the card, its buttons too, opens its menu at the pointer.
    onContextMenuCapture={(event) => {
      event.preventDefault();
      onMenu({ align: "start", x: event.clientX, y: event.clientY });
    }}
  >
    <TagStripe item={item} />
    <div className="flex min-w-0 flex-col gap-1.5">
      <Toggle
        className={cn(item.done && "text-muted-foreground line-through")}
        onToggle={onToggle}
        open={open}
      >
        {item.kind === "text" ? (
          <TextBody item={item} onOpenLink={onOpenLink} open={open} />
        ) : null}
        {item.kind === "image" ? <ImageBody item={item} open={open} /> : null}
        {item.kind === "file" ? <FileBody item={item} open={open} /> : null}
      </Toggle>
      {open ? (
        <Expansion
          item={item}
          onReopenWindow={onReopenWindow}
          onToggleStep={null}
        />
      ) : null}
      <SourceRow
        badges={[]}
        context={item.context}
        onOpenLink={() => {
          onOpenLink();
        }}
      />
      <BadgeLine
        badges={
          item.done
            ? [
                <Badge icon={Tick02Icon} key="done" label="Done">
                  Done
                </Badge>,
                ...metaBadges(item, now, open),
              ]
            : metaBadges(item, now, open)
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
