import {
  AppWindowIcon,
  Cancel01Icon,
  Copy01Icon,
  File01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import type {
  CaptureLinkedWindow,
  ComposerAttachment,
  ComposerFile,
} from "@shared/contracts";
import { DESCRIPTION_MAX } from "@shared/shelf";
import type { ReactNode } from "react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/** "Picture 2, 1440 × 900", or "Drawing 2", for the thumbnail and its buttons. */
const pictureName = (attachment: ComposerAttachment, index: number): string =>
  attachment.drawing === true
    ? `Drawing ${index + 1}`
    : `Picture ${index + 1}, ${attachment.widthPx} × ${attachment.heightPx}`;

/** What a click on a thumbnail does: a drawing opens to draw on again, a picture to annotate. */
const openLabel = (attachment: ComposerAttachment): string =>
  attachment.drawing === true ? "Edit" : "Annotate";

/** What a picture's thumbnail does besides showing it, where its composer offers more than Remove. */
export interface PictureActions {
  /** Opens it big to edit again: a picture in Annotate, a drawing in the drawing window. */
  readonly onOpen: (id: string) => void;
  readonly onCopy: (id: string) => void;
  /** Drags it out as a file. */
  readonly onDrag: (id: string) => void;
}

/** What waits beside a note besides its pictures: files and windows, each a chip in the same row. */
export interface StripExtras {
  readonly pictures?: PictureActions;
  readonly files?: readonly ComposerFile[];
  readonly onRemoveFile?: (id: string) => void;
  readonly windows?: readonly CaptureLinkedWindow[];
  readonly onRemoveWindow?: (id: string) => void;
  readonly onDescribeWindow?: (id: string, description: string) => void;
}

/** A small round button in a thumbnail's corner, named by its tooltip; with `reveal` it shows only with the pointer or the keyboard on the thumbnail. */
const CornerButton = ({
  className,
  icon,
  label,
  onClick,
  reveal,
  tip,
}: {
  readonly className: string;
  readonly icon: typeof Cancel01Icon;
  readonly label: string;
  readonly onClick: () => void;
  readonly reveal: boolean;
  readonly tip: string;
}) => (
  <span
    className={cn(
      "absolute flex",
      className,
      reveal &&
        "opacity-0 transition-opacity group-hover:opacity-100 group-has-[:focus-visible]:opacity-100"
    )}
  >
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          aria-label={label}
          className="size-5"
          onClick={onClick}
          size="icon-xs"
          type="button"
          variant="overlay"
        >
          <HugeiconsIcon icon={icon} size={12} />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  </span>
);

/** A picture as a thumbnail: a click opens it big, it drags out, and its corners copy and remove it. Without actions, only remove. */
const PictureThumb = ({
  actions,
  attachment,
  index,
  onRemove,
}: {
  readonly attachment: ComposerAttachment;
  readonly index: number;
  readonly actions: PictureActions | undefined;
  readonly onRemove: (id: string) => void;
}) => {
  const name = pictureName(attachment, index);

  const image = (
    <img
      alt={actions === undefined ? name : ""}
      className="ring-foreground/10 bg-muted block h-14 max-w-28 rounded-md object-cover ring-1"
      draggable={false}
      src={attachment.thumbUrl}
    />
  );

  return (
    <li
      className="group relative shrink-0 pt-1 pr-1"
      title={actions === undefined ? name : undefined}
    >
      {actions === undefined ? (
        image
      ) : (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              aria-label={`${openLabel(attachment)} ${name}`}
              className="focus-visible:ring-ring block cursor-pointer rounded-md outline-none focus-visible:ring-2"
              draggable
              onClick={() => {
                actions.onOpen(attachment.id);
              }}
              // Main hands the drag a file of its own, as the screenshot preview's picture does.
              onDragStart={(event) => {
                event.preventDefault();
                actions.onDrag(attachment.id);
              }}
              type="button"
            >
              {image}
            </button>
          </TooltipTrigger>
          <TooltipContent>
            {attachment.drawing === true
              ? "Open it to draw on again"
              : "Open it to draw on or add pins"}
          </TooltipContent>
        </Tooltip>
      )}
      {actions === undefined ? null : (
        <CornerButton
          className="top-0 left-0"
          icon={Copy01Icon}
          label={`Copy ${name}`}
          onClick={() => {
            actions.onCopy(attachment.id);
          }}
          reveal
          tip="Copy"
        />
      )}
      <CornerButton
        className="top-0 right-0"
        icon={Cancel01Icon}
        label={`Remove ${name}`}
        onClick={() => {
          onRemove(attachment.id);
        }}
        reveal={actions !== undefined}
        tip={attachment.drawing === true ? "Remove drawing" : "Remove picture"}
      />
    </li>
  );
};

/** A file or window waiting with the note: its icon and name, and ✕ to leave it out. Only the ✕ is a button, unless `children` makes the name one. */
const Chip = ({
  children,
  icon,
  name,
  onRemove,
  removeTip,
}: {
  readonly icon: typeof File01Icon;
  readonly name: string;
  readonly onRemove: () => void;
  readonly removeTip: string;
  /** The name as a button, where the chip does something. */
  readonly children?: ReactNode;
}) => (
  <li className="bg-muted text-foreground flex h-6 max-w-44 min-w-0 shrink-0 items-center gap-1 rounded-md pr-0.5 pl-1.5 text-xs">
    <HugeiconsIcon
      aria-hidden="true"
      className="text-muted-foreground shrink-0"
      icon={icon}
      size={12}
    />
    {children ?? (
      <span className="truncate" title={name}>
        {name}
      </span>
    )}
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          aria-label={`Remove ${name}`}
          className="size-5 shrink-0"
          onClick={onRemove}
          size="icon-xs"
          type="button"
          variant="ghost"
        >
          <HugeiconsIcon icon={Cancel01Icon} size={12} />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{removeTip}</TooltipContent>
    </Tooltip>
  </li>
);

/** A linked window's chip: its name opens a field for what it's for, saved with it as Details' windows keep theirs. */
const WindowChip = ({
  linked,
  onDescribe,
  onRemove,
}: {
  readonly linked: CaptureLinkedWindow;
  readonly onDescribe: ((description: string) => void) | undefined;
  readonly onRemove: () => void;
}) => (
  <Chip
    icon={AppWindowIcon}
    name={linked.name}
    onRemove={onRemove}
    removeTip="Remove window"
  >
    {onDescribe === undefined ? undefined : (
      <Popover>
        <PopoverTrigger asChild>
          <button
            aria-label={`${linked.name}: what it’s for`}
            className="hover:text-foreground min-w-0 cursor-pointer truncate rounded-sm outline-none focus-visible:underline"
            title={
              linked.description === ""
                ? linked.name
                : `${linked.name}\n${linked.description}`
            }
            type="button"
          >
            {linked.name}
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 p-2">
          <input
            aria-label={`Description of ${linked.name}`}
            autoFocus
            className="placeholder:text-muted-foreground w-full bg-transparent text-xs outline-none"
            maxLength={DESCRIPTION_MAX}
            onChange={(event) => {
              onDescribe(event.target.value);
            }}
            placeholder="What it’s for…"
            value={linked.description}
          />
        </PopoverContent>
      </Popover>
    )}
  </Chip>
);

/** One row of the strip: it scrolls sideways, never wraps. */
const ROW = "flex min-w-0 items-center gap-1 overflow-x-auto";

const NO_FILES: readonly ComposerFile[] = [];
const NO_WINDOWS: readonly CaptureLinkedWindow[] = [];

/** "2 pictures, a file and a window to save with the note", for a screen reader. */
const stripLabel = (pictures: number, files: number, windows: number) => {
  const parts = [
    [pictures, "picture"],
    [files, "file"],
    [windows, "window"],
  ] as const;

  const named = parts.flatMap(([count, what]) =>
    count > 0 ? [`${count} ${what}${count === 1 ? "" : "s"}`] : []
  );

  return `${named.join(", ")} to save with the note`;
};

/**
 * What waits beside a note, saved with it, inside the note's field: a row of picture thumbnails,
 * then a row of file and window chips, each scrolling sideways. However many there are, the field
 * grows by these two rows at most. Each is a list item with its own remove button, so the keyboard
 * reaches every one and a screen reader names how many there are.
 */
export const AttachmentStrip = ({
  attachments,
  files = NO_FILES,
  onDescribeWindow,
  onRemove,
  onRemoveFile,
  onRemoveWindow,
  pictures,
  windows = NO_WINDOWS,
}: StripExtras & {
  readonly attachments: readonly ComposerAttachment[];
  readonly onRemove: (id: string) => void;
}) =>
  attachments.length + files.length + windows.length === 0 ? null : (
    <fieldset
      aria-label={stripLabel(attachments.length, files.length, windows.length)}
      className="m-0 flex min-w-0 shrink-0 flex-col gap-1 border-0 px-1.5 pt-0.5 pb-1"
    >
      {attachments.length === 0 ? null : (
        <ul aria-label="Pictures" className={ROW}>
          {attachments.map((attachment, index) => (
            <PictureThumb
              actions={pictures}
              attachment={attachment}
              index={index}
              key={attachment.id}
              onRemove={onRemove}
            />
          ))}
        </ul>
      )}
      {files.length + windows.length === 0 ? null : (
        <ul aria-label="Files and windows" className={ROW}>
          {files.map((file) => (
            <Chip
              icon={File01Icon}
              key={file.id}
              name={file.name}
              onRemove={() => {
                onRemoveFile?.(file.id);
              }}
              removeTip="Remove file"
            />
          ))}
          {windows.map((linked) => (
            <WindowChip
              key={linked.id}
              linked={linked}
              onDescribe={
                onDescribeWindow === undefined
                  ? undefined
                  : (description) => {
                      onDescribeWindow(linked.id, description);
                    }
              }
              onRemove={() => {
                onRemoveWindow?.(linked.id);
              }}
            />
          ))}
        </ul>
      )}
    </fieldset>
  );
