import { cn } from "@inset/ui/lib/utils";
import { attachmentName } from "@shared/entry";
import { insetUrl } from "@shared/inset-url";
import type {
  AttachedImage,
  Attachment,
  ShelfItem,
  WindowRef,
} from "@shared/shelf";

import { Truncated } from "@/shared/clamp";
import { PinMarker } from "@/shared/pin-marker";

import { AttachmentTile, attachmentLabel } from "./attachment-strip";
import { PinLegend, StepChecklist, WindowStrip } from "./item-meta";
import { filledSteps, ROW_CAPS } from "./row-parts";

/**
 * The parts of an entry the Archive shows that the shelf's row (item-row.tsx)
 * only draws to act on: here nothing opens, ticks or goes. The row's own
 * read-only parts, its source line and badges, the Archive takes from it.
 */
export const CARD =
  "group bg-background/60 relative flex items-start gap-3 rounded-lg border px-3 py-2.5";

/** The frame around a picture, with a hairline inside its edge. */
const PICTURE_FRAME =
  "bg-muted after:ring-foreground/10 relative block shrink-0 overflow-hidden rounded-md after:pointer-events-none after:absolute after:inset-0 after:rounded-md after:ring-1 after:ring-inset";

const percent = (value: number, total: number): string =>
  `${(value / total) * 100}%`;

/** An entry's first picture as its open row shows it, ROW_CAPS.picture tall at most, with its numbered pins on it. */
export const PinnedImage = ({
  picture,
}: {
  readonly picture: AttachedImage;
}) => {
  const { image } = picture;

  return (
    <span className={cn(PICTURE_FRAME, "my-1 w-fit max-w-full")}>
      <img
        alt={attachmentName(picture)}
        className="block h-auto max-h-(--picture) w-auto max-w-full"
        draggable={false}
        height={image.heightPx}
        src={insetUrl.attachment(image.file)}
        style={{ "--picture": `${ROW_CAPS.picture}px` }}
        width={image.widthPx}
      />
      {picture.pins.map((pin, index) => (
        <PinMarker
          height={20}
          inset
          // Pins have no identity but their place, which is their number.
          // oxlint-disable-next-line react/no-array-index-key
          key={index}
          left={percent(pin.x, image.widthPx)}
          number={index + 1}
          top={percent(pin.y, image.heightPx)}
        />
      ))}
    </span>
  );
};

/** The open entry's other pictures and files, each a tile beside its name. */
export const AttachmentList = ({
  attachments,
}: {
  readonly attachments: readonly Attachment[];
}) =>
  attachments.length === 0 ? null : (
    <ul aria-label="Attachments" className="mt-1.5 flex flex-col gap-1.5">
      {attachments.map((attachment) => (
        <li
          className="flex min-w-0 items-center gap-2"
          key={attachment.id}
          title={attachmentLabel(attachment)}
        >
          <AttachmentTile face={attachment} />
          <Truncated
            className="min-w-0 text-sm"
            text={attachmentName(attachment)}
          />
        </li>
      ))}
    </ul>
  );

/** What an open entry shows besides its words and attachments: its picture's pin labels, the description, its steps and the linked windows. */
export const Expansion = ({
  item,
  onReopenWindow,
  picture,
}: {
  readonly item: ShelfItem;
  /** The picture the entry shows whole, whose pins it lists. */
  readonly picture: AttachedImage | null;
  readonly onReopenWindow: (window: WindowRef) => void;
}) => {
  const description = item.description.trim();
  const steps = filledSteps(item.steps);
  const pins = picture?.pins ?? [];
  const labelled = pins.some((pin) => pin.label !== undefined);

  if (
    description === "" &&
    steps.length === 0 &&
    item.windows.length === 0 &&
    !labelled
  ) {
    return null;
  }

  return (
    <div className="flex flex-col gap-2 pt-0.5">
      {labelled ? <PinLegend pins={pins} shown={pins.length} /> : null}
      {description === "" ? null : (
        <p className="text-muted-foreground text-sm leading-snug break-words whitespace-pre-wrap">
          {description}
        </p>
      )}
      {steps.length === 0 ? null : (
        <StepChecklist onToggle={null} steps={item.steps} />
      )}
      {item.windows.length === 0 ? null : (
        <WindowStrip onReopen={onReopenWindow} windows={item.windows} />
      )}
    </div>
  );
};
