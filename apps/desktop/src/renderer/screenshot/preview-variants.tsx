import { NoteEditIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import type { PreviewStyle } from "@shared/contracts";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/**
 * Prototypes of the screenshot preview's actions for the owner to pick from (#168): the view
 * names one in `previewStyle`, which only the screen scenes set. Both are B, Add to Shelf with a
 * note button, at the shelf's own button size (`sm`, as Quick Capture's Save), white on the picture.
 */
interface VariantProps {
  /** The pill's words now: Add to Shelf, Saving…, Retry. */
  readonly addLabel: string;
  readonly addName: string;
  readonly saving: boolean;
  readonly onAdd: () => void;
  readonly onWrite: () => void;
}

const NoteTip = ({ children }: { readonly children: React.ReactNode }) => (
  <Tooltip>
    <TooltipTrigger asChild>{children}</TooltipTrigger>
    <TooltipContent>Add a Note</TooltipContent>
  </Tooltip>
);

/** B1: Add to Shelf, then a square note button of the same height and look, an even gap apart. */
const SplitButtons = ({
  addLabel,
  addName,
  onAdd,
  onWrite,
  saving,
}: VariantProps) => (
  <div className="flex items-center gap-1">
    <Button
      aria-disabled={saving ? true : undefined}
      aria-label={addName}
      onClick={onAdd}
      size="sm"
      variant="overlay"
    >
      {addLabel}
    </Button>
    <NoteTip>
      <Button
        aria-label="Add a Note"
        onClick={onWrite}
        size="icon-sm"
        variant="overlay"
      >
        <HugeiconsIcon icon={NoteEditIcon} />
      </Button>
    </NoteTip>
  </div>
);

/** A half of the joined pill: the white overlay's ink and hover, no surface of its own. */
const SEGMENT =
  "flex h-7 items-center justify-center text-xs font-medium text-black outline-none hover:bg-black/5 focus-visible:bg-black/10";

/** B2: one white pill, Add to Shelf │ ✎, a thin rule between and the note half a fixed width. */
const JoinedPill = ({
  addLabel,
  addName,
  onAdd,
  onWrite,
  saving,
}: VariantProps) => (
  <div className="flex items-center overflow-hidden rounded-lg bg-white shadow-md">
    <button
      aria-disabled={saving ? true : undefined}
      aria-label={addName}
      className={`${SEGMENT} px-2.5`}
      onClick={onAdd}
      type="button"
    >
      {addLabel}
    </button>
    <span aria-hidden="true" className="h-4 w-px bg-black/15" />
    <NoteTip>
      <button
        aria-label="Add a Note"
        className={`${SEGMENT} w-8`}
        onClick={onWrite}
        type="button"
      >
        <HugeiconsIcon className="size-4" icon={NoteEditIcon} />
      </button>
    </NoteTip>
  </div>
);

/** The actions over the picture, by the take the scenes name. */
export const VariantActions = ({
  variant,
  ...props
}: VariantProps & { readonly variant: PreviewStyle }) =>
  variant === "joined" ? (
    <JoinedPill {...props} />
  ) : (
    <SplitButtons {...props} />
  );
