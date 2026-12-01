import {
  ArchiveRestoreIcon,
  ArrowDown01Icon,
  Calendar03Icon,
  CheckmarkCircle02Icon,
  Copy01Icon,
  Tick02Icon,
  Delete02Icon,
  File01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import { tagHex } from "@shared/colors";
import { dateText, dueChipText, parseDay } from "@shared/due";
import { insetUrl } from "@shared/inset-url";
import { hasDetails, itemText, sourceLines } from "@shared/shelf";
import type {
  FileItem,
  ImageItem,
  Pin,
  ShelfItem,
  Step,
  WindowRef,
} from "@shared/shelf";
import { keyText } from "@shared/shortcut";
import type { ReactNode } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { PinGlyph, PinMarker } from "@/shared/pin-marker";
import { isMac } from "@/shared/platform";
import { whenText } from "@/shelf/format";
import { dueTone } from "@/shelf/item-meta";
import { LinkList, SourceLine } from "@/shelf/item-row";
import { Markdown } from "@/shelf/markdown";

const SURFACE = "border-foreground/10 rounded-lg border";

export const TagDot = ({
  className,
  item,
}: {
  readonly className: string;
  readonly item: ShelfItem;
}) => {
  const tag = tagHex(item);

  return tag === null ? null : (
    <span
      aria-hidden="true"
      className={cn("shrink-0 rounded-full bg-(--swatch)", className)}
      style={{ "--swatch": tag }}
    />
  );
};

const FILE_SIZE = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 1,
  notation: "compact",
  style: "unit",
  unit: "byte",
  unitDisplay: "narrow",
});

const KIND_LABEL: Readonly<Record<ImageItem["via"], string>> = {
  area: "Screen area",
  drawing: "Drawing",
  paste: "Pasted image",
  pin: "Pinned spot",
  screenshot: "Screenshot",
};

const percent = (value: number, total: number): string =>
  `${(value / total) * 100}%`;

const DetailSection = ({
  children,
  label,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) => (
  <section aria-label={label} className="flex flex-col gap-1.5">
    <h3 className="text-muted-foreground text-xs font-medium">{label}</h3>
    {children}
  </section>
);

const ReadOnlyPins = ({ pins }: { readonly pins: readonly Pin[] }) => {
  const labelled = pins.flatMap((pin, index) =>
    pin.label === undefined ? [] : [{ index, label: pin.label }]
  );

  if (labelled.length === 0) {
    return null;
  }

  return (
    <DetailSection label="Pins">
      <ol className={cn(SURFACE, "flex flex-col gap-1.5 px-3 py-2.5")}>
        {labelled.map(({ index, label }) => (
          <li className="flex items-baseline gap-2 text-sm" key={index}>
            <PinGlyph number={index + 1} />
            <span className="min-w-0 break-words">{label}</span>
          </li>
        ))}
      </ol>
    </DetailSection>
  );
};

const ReadOnlySteps = ({ steps }: { readonly steps: readonly Step[] }) => {
  const filled = steps.filter((step) => step.text.trim() !== "");

  if (filled.length === 0) {
    return null;
  }

  return (
    <DetailSection label="Next steps">
      <ul className={cn(SURFACE, "flex flex-col gap-1.5 px-3 py-2.5")}>
        {filled.map((step) => (
          <li className="flex items-start gap-2 text-sm" key={step.id}>
            <HugeiconsIcon
              className={cn(
                "mt-0.5 shrink-0",
                step.done ? "text-pin" : "text-muted-foreground/50"
              )}
              icon={CheckmarkCircle02Icon}
              size={15}
            />
            <span
              className={cn(
                "min-w-0 break-words",
                step.done && "text-muted-foreground line-through"
              )}
            >
              {step.text}
            </span>
          </li>
        ))}
      </ul>
    </DetailSection>
  );
};

const ReadOnlyWindows = ({
  onReopenWindow,
  windows,
}: {
  readonly windows: readonly WindowRef[];
  readonly onReopenWindow: (window: WindowRef) => void;
}) => {
  if (windows.length === 0) {
    return null;
  }

  return (
    <DetailSection label="Linked windows">
      <div className="flex flex-col gap-2">
        {windows.map((window) => {
          const title = window.title ?? window.app ?? "Window";

          return (
            <div
              className={cn(SURFACE, "flex items-start gap-2.5 px-3 py-2.5")}
              key={window.id}
            >
              {window.thumb === null ? null : (
                <img
                  alt={title}
                  className="bg-muted h-12 w-18 shrink-0 rounded object-cover"
                  draggable={false}
                  src={insetUrl.attachment(window.thumb.file)}
                />
              )}
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <button
                  className="focus-visible:ring-ring/50 self-start rounded-sm text-left text-sm font-medium outline-none hover:underline focus-visible:ring-3"
                  onClick={() => {
                    onReopenWindow(window);
                  }}
                  type="button"
                >
                  {title}
                </button>
                {window.app === null || window.app === title ? null : (
                  <span className="text-muted-foreground truncate text-xs">
                    {window.app}
                  </span>
                )}
                {window.description.trim() === "" ? null : (
                  <p className="text-muted-foreground text-xs break-words whitespace-pre-wrap">
                    {window.description}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </DetailSection>
  );
};

const ImageContent = ({
  item,
  onDragOut,
}: {
  readonly item: ImageItem;
  readonly onDragOut: () => void;
}) => (
  <div className="flex flex-col gap-2.5">
    <div
      className="bg-muted after:ring-foreground/10 relative block w-full cursor-grab overflow-hidden rounded-lg after:pointer-events-none after:absolute after:inset-0 after:rounded-lg after:ring-1 after:ring-inset active:cursor-grabbing"
      draggable
      onDragStart={(event) => {
        event.preventDefault();
        onDragOut();
      }}
      title="Drag into another app"
    >
      {/* Exactly the shown image's box, at most 20rem (max-h-80) tall, so each pin lands on its pixel. */}
      <div
        className="relative mx-auto aspect-(--image-ratio) w-[min(100%,calc(20rem*var(--image-ratio)))]"
        style={{ "--image-ratio": item.image.widthPx / item.image.heightPx }}
      >
        <img
          alt={
            item.title ?? (item.note === "" ? KIND_LABEL[item.via] : item.note)
          }
          className="block size-full"
          draggable={false}
          height={item.image.heightPx}
          src={insetUrl.attachment(item.image.file)}
          width={item.image.widthPx}
        />
        {item.pins.map((pin, index) => (
          <PinMarker
            height={20}
            // oxlint-disable-next-line react/no-array-index-key -- a pin's place is its number.
            key={index}
            left={percent(pin.x, item.image.widthPx)}
            number={index + 1}
            top={percent(pin.y, item.image.heightPx)}
          />
        ))}
      </div>
    </div>
    {item.title === null ? null : (
      <h2 className="text-sm font-medium break-words">{item.title}</h2>
    )}
    {item.note.trim() === "" ? null : (
      <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">
        {item.note}
      </p>
    )}
  </div>
);

const FileContent = ({
  item,
  onDragOut,
}: {
  readonly item: FileItem;
  readonly onDragOut: () => void;
}) => (
  <div className="flex flex-col gap-2.5">
    {item.title === null ? null : (
      <h2 className="text-sm font-medium break-words">{item.title}</h2>
    )}
    <div
      className={cn(
        SURFACE,
        "flex cursor-grab items-center gap-2.5 px-3 py-2.5 active:cursor-grabbing"
      )}
      draggable
      onDragStart={(event) => {
        event.preventDefault();
        onDragOut();
      }}
      title="Drag into another app"
    >
      <HugeiconsIcon
        className="text-muted-foreground shrink-0"
        icon={File01Icon}
        size={18}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{item.file.name}</p>
        <p className="text-muted-foreground text-xs">
          {FILE_SIZE.format(item.file.bytes)} · Drag out to use
        </p>
      </div>
    </div>
    {item.note.trim() === "" ? null : (
      <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">
        {item.note}
      </p>
    )}
  </div>
);

const PrimaryContent = ({
  item,
  onDragOut,
  onOpenLink,
}: {
  readonly item: ShelfItem;
  readonly onOpenLink: (url?: string) => void;
  readonly onDragOut: () => void;
}) => {
  if (item.kind === "text") {
    return (
      <Markdown
        className="text-base leading-relaxed break-words"
        interactive
        onOpenLink={onOpenLink}
        text={item.text}
      />
    );
  }

  if (item.kind === "image") {
    return <ImageContent item={item} onDragOut={onDragOut} />;
  }

  return <FileContent item={item} onDragOut={onDragOut} />;
};

const CopyActions = ({
  copied,
  item,
  onCopy,
  onCopyDetails,
  onCopySource,
  onCopyWithLink,
}: {
  readonly item: ShelfItem;
  readonly copied: boolean;
  readonly onCopy: () => void;
  readonly onCopyDetails: () => void;
  readonly onCopyWithLink: () => void;
  readonly onCopySource: () => void;
}) => {
  const showDetailsCopy =
    hasDetails(item) || (item.context?.url ?? null) !== null;

  const showLinkCopy = (item.context?.url ?? null) !== null;
  const showSourceCopy = sourceLines(item.context).length > 0;
  const hasCopyMenu = showDetailsCopy || showLinkCopy || showSourceCopy;

  return (
    <div className="flex items-center gap-1">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            aria-label={copied ? "Copied" : "Copy"}
            onClick={onCopy}
            size="icon-sm"
            variant="ghost"
          >
            <HugeiconsIcon icon={copied ? Tick02Icon : Copy01Icon} />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          Copy ({keyText("CommandOrControl+C", isMac)})
        </TooltipContent>
      </Tooltip>
      {hasCopyMenu ? (
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button
              aria-label="More copy options"
              className="w-5"
              size="icon-sm"
              variant="ghost"
            >
              <HugeiconsIcon icon={ArrowDown01Icon} size={14} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {showDetailsCopy ? (
              <DropdownMenuItem onSelect={onCopyDetails}>
                Copy with Details
              </DropdownMenuItem>
            ) : null}
            {showLinkCopy ? (
              <DropdownMenuItem onSelect={onCopyWithLink}>
                Copy with Link
              </DropdownMenuItem>
            ) : null}
            {showSourceCopy ? (
              <DropdownMenuItem onSelect={onCopySource}>
                Copy Source
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  );
};

const DetailDue = ({
  due,
  now,
}: {
  readonly due: string | null;
  readonly now: Date;
}) => {
  if (due === null) {
    return null;
  }

  const dueDate = parseDay(due);

  return (
    <DetailSection label="Due">
      <div className="flex items-center gap-2">
        <span
          className={cn(
            "inline-flex h-6 items-center gap-1.5 rounded-md px-2 text-xs font-medium",
            dueTone(due, now)
          )}
        >
          <HugeiconsIcon icon={Calendar03Icon} size={12} />
          {dueChipText(due, now)}
        </span>
        {dueDate === null ? null : (
          <span className="text-muted-foreground text-xs">
            {dateText(dueDate, now, { weekday: true })}
          </span>
        )}
      </div>
    </DetailSection>
  );
};

/** Where the item was, when it was archived and made, and how: one muted line above it. */
const DetailMeta = ({
  item,
  sectionName,
}: {
  readonly item: ShelfItem;
  readonly sectionName: string;
}) => {
  const parts = [
    item.archivedAt === undefined
      ? sectionName
      : `Archived ${whenText(item.archivedAt)} from ${sectionName}`,
    `Created ${whenText(item.createdAt)}`,
    item.kind === "text" && item.via === "selection"
      ? "From a selection"
      : null,
    item.kind === "image" ? KIND_LABEL[item.via] : null,
    item.kind === "file" ? FILE_SIZE.format(item.file.bytes) : null,
    item.done ? "Checked" : null,
  ].filter((part) => part !== null);

  return (
    <p className="text-muted-foreground flex items-start gap-2 text-xs leading-4">
      <TagDot className="mt-1 size-2" item={item} />
      <span className="min-w-0">{parts.join(" · ")}</span>
    </p>
  );
};

export interface ArchiveDetailProps {
  readonly item: ShelfItem;
  readonly sectionName: string;
  readonly now: Date;
  readonly copied: boolean;
  readonly onRestore: () => void;
  readonly onDelete: () => void;
  readonly onCopy: () => void;
  readonly onCopyDetails: () => void;
  readonly onCopyWithLink: () => void;
  readonly onCopySource: () => void;
  readonly onOpenLink: (url?: string) => void;
  readonly onReopenWindow: (window: WindowRef) => void;
  readonly onDragOut: () => void;
}

/** Read-only inspector pane for one archived item, with Restore, Copy, and Delete actions. */
export const ArchiveDetail = ({
  copied,
  item,
  now,
  onCopy,
  onCopyDetails,
  onCopySource,
  onCopyWithLink,
  onDelete,
  onDragOut,
  onOpenLink,
  onReopenWindow,
  onRestore,
  sectionName,
}: ArchiveDetailProps) => (
  <div className="flex min-h-0 flex-1 flex-col">
    <div className="flex shrink-0 items-center justify-end gap-1 border-b px-3 py-2">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button onClick={onRestore} size="sm" variant="default">
            <HugeiconsIcon icon={ArchiveRestoreIcon} />
            Restore
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom">Restore to the shelf (A)</TooltipContent>
      </Tooltip>
      <CopyActions
        copied={copied}
        item={item}
        onCopy={onCopy}
        onCopyDetails={onCopyDetails}
        onCopySource={onCopySource}
        onCopyWithLink={onCopyWithLink}
      />
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            aria-label="Delete permanently"
            onClick={onDelete}
            size="icon-sm"
            variant="ghost"
          >
            <HugeiconsIcon className="text-destructive" icon={Delete02Icon} />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          Delete ({keyText("Backspace", isMac)})
        </TooltipContent>
      </Tooltip>
    </div>

    <div className="shelf-list flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
      <DetailMeta item={item} sectionName={sectionName} />
      <PrimaryContent
        item={item}
        onDragOut={onDragOut}
        onOpenLink={onOpenLink}
      />

      {item.context !== null ||
      (item.kind === "text" && item.links.length > 0) ? (
        <div className="flex flex-col gap-1">
          {item.context === null ? null : (
            <SourceLine
              context={item.context}
              onOpenLink={() => {
                onOpenLink();
              }}
            />
          )}
          {item.kind === "text" && item.links.length > 0 ? (
            <LinkList links={item.links} onOpenLink={onOpenLink} />
          ) : null}
        </div>
      ) : null}

      {item.kind === "image" ? <ReadOnlyPins pins={item.pins} /> : null}

      {item.description.trim() === "" ? null : (
        <DetailSection label="Description">
          <Markdown
            className="text-sm leading-relaxed break-words"
            interactive
            onOpenLink={onOpenLink}
            text={item.description}
          />
        </DetailSection>
      )}

      <ReadOnlySteps steps={item.steps} />
      <DetailDue due={item.due} now={now} />
      <ReadOnlyWindows onReopenWindow={onReopenWindow} windows={item.windows} />
    </div>
  </div>
);

export const ArchiveMultiSelect = ({
  count,
  onCopyList,
  onDelete,
  onRestore,
}: {
  readonly count: number;
  readonly onRestore: () => void;
  readonly onCopyList: () => void;
  readonly onDelete: () => void;
}) => (
  <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
    <p className="text-sm font-medium">{count} archived items selected</p>
    <div className="flex flex-wrap items-center justify-center gap-2">
      <Button onClick={onRestore} size="sm" variant="default">
        <HugeiconsIcon icon={ArchiveRestoreIcon} />
        Restore {count} Items
      </Button>
      <Button onClick={onCopyList} size="sm" variant="outline">
        Copy as List
      </Button>
      <Button onClick={onDelete} size="sm" variant="destructive">
        Delete {count} Items
      </Button>
    </div>
  </div>
);

export const archiveExcerpt = (item: ShelfItem): string =>
  item.kind === "text" ? item.text : (item.title ?? itemText(item));
