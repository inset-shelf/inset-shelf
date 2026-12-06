import { Button } from "@inset/ui/components/button";
import type { ReactNode } from "react";

/** The Remove of a row in Quick Capture: a labelled button, never a bare ✕. */
export const RemoveButton = ({
  name,
  onRemove,
}: {
  /** What it removes, for a screen reader: "Remove due date". */
  readonly name: string;
  readonly onRemove: () => void;
}) => (
  <Button
    aria-label={`Remove ${name}`}
    className="shrink-0"
    onClick={onRemove}
    size="xs"
    type="button"
    // Outline, as every other secondary control in the panel: grey words alone read as a label.
    variant="outline"
  >
    Remove
  </Button>
);

/**
 * Something added to a capture, under its note: what it is as a quiet label, the thing itself to
 * edit, and Remove. Details, pictures and linked windows all read this way.
 */
export const DetailRow = ({
  children,
  label,
  remove,
}: {
  readonly children: ReactNode;
  readonly label: string;
  /** Its Remove; none where each part has its own. */
  readonly remove?: ReactNode;
}) => (
  <div className="flex min-w-0 items-start gap-2">
    <span className="text-muted-foreground w-20 shrink-0 pt-1 text-xs">
      {label}
    </span>
    <div className="min-w-0 flex-1">{children}</div>
    {remove}
  </div>
);
