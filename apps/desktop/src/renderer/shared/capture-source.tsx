import { HugeiconsIcon } from "@hugeicons/react";
import type { CaptureSelection } from "@shared/contracts";
import type { ItemContext } from "@shared/shelf";
import { sourceLabel } from "@shared/web-source";
import { useState } from "react";

import { SourceText, sourceIcon } from "@/shelf/item-row";

/**
 * Where a capture came from (the page, window or file in front), saved as the note's source. The
 * "+" menu leaves it out, and puts it back.
 */
export const useCaptureSource = ({
  keepAtFirst,
  selection,
  source,
}: {
  /** Its source stands in when the view names none. */
  readonly selection?: CaptureSelection | null;
  readonly source: ItemContext | null | undefined;
  /** False when a draft put back had its source left out. */
  readonly keepAtFirst: boolean;
}) => {
  const [keep, setKeep] = useState(keepAtFirst);

  const from = source === undefined ? (selection?.context ?? null) : source;
  const label = from === null ? "" : sourceLabel(from).label;

  return {
    from,
    /** There is a source to keep or leave out. */
    known: label !== "",
    keep,
    label,
    /** It is saved with the note. */
    shown: keep && label !== "",
    toggle: (): void => {
      setKeep((kept) => !kept);
    },
  };
};

/**
 * Where the capture came from, in the quiet line a row on the shelf shows its source in: the
 * site's or editor's icon and the words. Not a link here: nothing is saved yet to open.
 */
export const SourceLine = ({ context }: { readonly context: ItemContext }) => {
  const found = sourceLabel(context);
  const icon = sourceIcon(context, found);

  return found.label === "" ? null : (
    <p
      className="text-muted-foreground flex min-w-0 items-center gap-1 text-xs"
      title={found.label}
    >
      {icon === null ? null : (
        <HugeiconsIcon className="shrink-0" icon={icon} size={12} />
      )}
      <SourceText label={found.label} />
    </p>
  );
};
