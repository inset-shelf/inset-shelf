import { AppWindowMacIcon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { CaptureSelection } from "@shared/contracts";
import type { ItemContext } from "@shared/shelf";
import { sourceLabel } from "@shared/web-source";
import { useState } from "react";

import { InputGroupButton } from "@/components/ui/input-group";
import { tooltipText, Truncated } from "@/shared/clamp";

/**
 * At the end of the note's line: the page, window or file Quick Capture was
 * opened from, saved as the note's source. × saves the note without it.
 */
export const SourceChip = ({
  label,
  onRemove,
}: {
  readonly label: string;
  /** Absent on an item already saved, whose source stays. */
  readonly onRemove?: () => void;
}) => (
  <span className="bg-pin/14 text-pin-ink dark:bg-pin/22 inline-flex h-5 max-w-full min-w-0 items-center gap-1 rounded-md pl-1.5 text-xs font-medium">
    <HugeiconsIcon className="size-3 shrink-0" icon={AppWindowMacIcon} />
    <span className="sr-only">Saved with its source, </span>
    <Truncated text={label} tooltip={`Saved with its source, ${label}`} />
    {onRemove === undefined ? (
      <span className="w-1.5 shrink-0" />
    ) : (
      <InputGroupButton
        aria-label={`Save without ${label}`}
        className="size-5 shrink-0"
        onClick={onRemove}
        size="icon-xs"
        title={tooltipText(`Save without ${label}`)}
      >
        <HugeiconsIcon className="size-3" icon={Cancel01Icon} />
      </InputGroupButton>
    )}
  </span>
);

/**
 * The source chip at the end of the note's line, while the note keeps where
 * it was captured: the same chip in Quick Capture, with or without a
 * selection, and on the screenshot card.
 */
export const useSourceChip = ({
  onRemoved,
  keepAtFirst,
  removable = true,
  selection,
  source,
}: {
  /** False on an item already saved: its source stays. */
  readonly removable?: boolean;
  /** Its source stands in when the view names none. */
  readonly selection?: CaptureSelection | null;
  readonly onRemoved: () => void;
  readonly source: ItemContext | null | undefined;
  /** False when a draft put back had its chip removed. */
  readonly keepAtFirst: boolean;
}) => {
  const [keep, setKeep] = useState(keepAtFirst);

  const from = source === undefined ? (selection?.context ?? null) : source;
  const label = from === null ? "" : sourceLabel(from).label;

  const shown = keep && label !== "";

  return {
    chip: shown ? (
      <SourceChip
        label={label}
        onRemove={
          removable
            ? () => {
                setKeep(false);
                onRemoved();
              }
            : undefined
        }
      />
    ) : null,
    keep,
    shown,
  };
};
