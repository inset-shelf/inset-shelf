import {
  Cancel01Icon,
  Copy01Icon,
  PaintBrush01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import type { ComposerAttachment } from "@shared/contracts";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/** "Picture 2, 1440 × 900", or "Drawing 2", for the picture and its buttons. */
const pictureName = (attachment: ComposerAttachment, index: number): string =>
  attachment.drawing === true
    ? `Drawing ${index + 1}`
    : `Picture ${index + 1}, ${attachment.widthPx} × ${attachment.heightPx}`;

/** What a click on it does: a drawing opens to draw on again, a picture to annotate. */
const actionOf = (attachment: ComposerAttachment): string =>
  attachment.drawing === true ? "Edit" : "Annotate";

/**
 * The screenshots and pictures waiting beside a Quick Capture note, in a
 * column to its right, as the screenshot card shows its picture beside its
 * note. A click opens one in the drawing window to draw on and pin;
 * Quick Capture comes back once it closes. The editor opens only on that click, so Quick Capture stays as
 * fast as ever.
 */
export const WaitingPictures = ({
  attachments,
  onCopy,
  onDrag,
  onEdit,
  onRemove,
}: {
  readonly attachments: readonly ComposerAttachment[];
  /** Copies it, as the screenshot preview's Copy does. */
  readonly onCopy: (id: string) => void;
  /** Drags it out as a file, as the screenshot preview's picture drags. */
  readonly onDrag: (id: string) => void;
  readonly onEdit: (id: string) => void;
  readonly onRemove: (id: string) => void;
}) => (
  <ul
    aria-label={
      attachments.length === 1
        ? "1 picture to save with the note"
        : `${attachments.length} pictures to save with the note`
    }
    className="flex max-h-[min(30rem,calc(100svh-3rem))] w-60 shrink-0 flex-col gap-2 overflow-y-auto"
  >
    {attachments.map((attachment, index) => (
      <li className="group relative shrink-0" key={attachment.id}>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              aria-label={`${actionOf(attachment)} ${pictureName(attachment, index)}`}
              className="bg-muted ring-foreground/10 focus-visible:ring-ring relative block w-full cursor-pointer overflow-hidden rounded-lg ring-1 outline-none focus-visible:ring-2"
              draggable
              onClick={() => {
                onEdit(attachment.id);
              }}
              // Main hands the drag a file of its own, as the screenshot preview's picture does.
              onDragStart={(event) => {
                event.preventDefault();
                onDrag(attachment.id);
              }}
              type="button"
            >
              <img
                alt=""
                className="block max-h-48 w-full object-contain"
                draggable={false}
                src={attachment.thumbUrl}
              />
              {/* On hover or focus the picture dims and says what a click does, as the screenshot card's actions show. */}
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity group-hover:opacity-100 group-has-[:focus-visible]:opacity-100">
                <span className="flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-medium text-black shadow-sm">
                  <HugeiconsIcon icon={PaintBrush01Icon} size={14} />
                  {actionOf(attachment)}
                </span>
              </span>
            </button>
          </TooltipTrigger>
          <TooltipContent>
            {attachment.drawing === true
              ? "Open it to draw on again"
              : "Draw on it or add pins"}
          </TooltipContent>
        </Tooltip>
        {/* Copy shows with the pointer or the keyboard on the picture, as the screenshot preview's does. */}
        <span className="absolute top-1.5 left-1.5 flex opacity-0 transition-opacity group-hover:opacity-100 group-has-[:focus-visible]:opacity-100">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                aria-label={`Copy ${pictureName(attachment, index)}`}
                className="size-6"
                onClick={() => {
                  onCopy(attachment.id);
                }}
                size="icon-xs"
                type="button"
                variant="overlay"
              >
                <HugeiconsIcon icon={Copy01Icon} size={12} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Copy</TooltipContent>
          </Tooltip>
        </span>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              aria-label={`Remove ${pictureName(attachment, index)}`}
              className="absolute top-1.5 right-1.5 size-6"
              onClick={() => {
                onRemove(attachment.id);
              }}
              size="icon-xs"
              type="button"
              variant="overlay"
            >
              <HugeiconsIcon icon={Cancel01Icon} size={12} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {attachment.drawing === true ? "Remove drawing" : "Remove picture"}
          </TooltipContent>
        </Tooltip>
      </li>
    ))}
  </ul>
);
