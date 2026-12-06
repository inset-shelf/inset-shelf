import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import type { ComposerAttachment } from "@shared/contracts";

import { DetailRow, RemoveButton } from "./detail-row";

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
  labelled = false,
  onRemove,
}: {
  readonly attachments: readonly ComposerAttachment[];
  /** Quick Capture: a row of its own under the note, each picture with a Remove under it. */
  readonly labelled?: boolean;
  readonly onRemove: (id: string) => void;
}) => {
  if (attachments.length === 0) {
    return null;
  }

  return labelled ? (
    <LabelledPictures attachments={attachments} onRemove={onRemove} />
  ) : (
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
        </li>
      ))}
    </ul>
  );
};

const LabelledPictures = ({
  attachments,
  onRemove,
}: {
  readonly attachments: readonly ComposerAttachment[];
  readonly onRemove: (id: string) => void;
}) => (
  <DetailRow label={attachments.length === 1 ? "Picture" : "Pictures"}>
    <ul
      aria-label={
        attachments.length === 1
          ? "1 picture to save with the note"
          : `${attachments.length} pictures to save with the note`
      }
      className="flex gap-2 overflow-x-auto pb-0.5"
    >
      {attachments.map((attachment, index) => (
        <li
          className="flex shrink-0 flex-col items-start gap-0.5"
          key={attachment.id}
          title={pictureName(attachment, index)}
        >
          <img
            alt={pictureName(attachment, index)}
            className="ring-foreground/10 bg-muted block h-12 max-w-24 rounded-md object-cover ring-1"
            draggable={false}
            src={attachment.thumbUrl}
          />
          <RemoveButton
            name={pictureName(attachment, index)}
            onRemove={() => {
              onRemove(attachment.id);
            }}
          />
        </li>
      ))}
    </ul>
  </DetailRow>
);
