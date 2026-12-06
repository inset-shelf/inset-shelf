import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import type { ComposerAttachment } from "@shared/contracts";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/** "Picture 2, 1440 × 900", for the thumbnail and its remove button. */
const pictureName = (attachment: ComposerAttachment, index: number): string =>
  `Picture ${index + 1}, ${attachment.widthPx} × ${attachment.heightPx}`;

/**
 * The screenshots and pictures waiting beside a note, saved with it. Each is
 * a list item with its own remove button, so the keyboard reaches every one
 * and a screen reader names how many there are.
 */
export const AttachmentStrip = ({
  attachments,
  onRemove,
}: {
  readonly attachments: readonly ComposerAttachment[];
  readonly onRemove: (id: string) => void;
}) =>
  attachments.length === 0 ? null : (
    <ul
      aria-label={
        attachments.length === 1
          ? "1 picture to save with the note"
          : `${attachments.length} pictures to save with the note`
      }
      className="flex shrink-0 gap-1 overflow-x-auto px-1.5 pt-0.5 pb-1"
    >
      {attachments.map((attachment, index) => (
        <li
          className="relative shrink-0 pt-1 pr-1"
          key={attachment.id}
          title={pictureName(attachment, index)}
        >
          <img
            alt={pictureName(attachment, index)}
            className="ring-foreground/10 bg-muted block h-14 max-w-28 rounded-md object-cover ring-1"
            draggable={false}
            src={attachment.thumbUrl}
          />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                aria-label={`Remove ${pictureName(attachment, index)}`}
                className="absolute top-0 right-0 size-5"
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
            <TooltipContent>Remove picture</TooltipContent>
          </Tooltip>
        </li>
      ))}
    </ul>
  );
