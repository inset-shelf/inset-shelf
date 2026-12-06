import type { CaptureSelection } from "@shared/contracts";
import type { ItemContext } from "@shared/shelf";
import { sourceLabel } from "@shared/web-source";
import { useState } from "react";

/**
 * Where a capture came from (the page, window or file in front), saved as the note's source. It
 * shows as a quiet "From …" line; the Add menu leaves it out, and puts it back.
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

/** The quiet line that says where the capture came from: static text, never a chip or a button. */
export const SourceLine = ({ label }: { readonly label: string }) => (
  <p className="text-muted-foreground truncate text-xs" title={label}>
    From {label}
  </p>
);
