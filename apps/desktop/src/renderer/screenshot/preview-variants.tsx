import { NoteEditIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import type { PreviewStyle } from "@shared/contracts";

import { NOTICE_CLASS } from "@/components/ui/notice";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/**
 * Prototypes of the screenshot preview's actions for the owner to pick from (#168): the view
 * names one in `previewStyle`, which only the screen scenes set. Each keeps the picture in
 * view, dimmed at most, and ⋯ for the rest.
 */
interface VariantProps {
  /** The pill's words now: Add to Shelf, Saving…, Retry. */
  readonly addLabel: string;
  readonly addName: string;
  readonly saving: boolean;
  readonly onAdd: () => void;
  readonly onWrite: () => void;
  /** The capture keys, "⇧ ⇧", which add it. A note has no key before it is added: a lone key while it shows is for the app in front. */
  readonly addKeys: string | undefined;
}

const KEYS = "text-muted-foreground font-normal";

/** A: the text capture's receipt, as a pill of two halves: Add to Shelf and its keys, then Add note and its key. Always in view. */
const ReceiptPill = ({
  addKeys,
  addLabel,
  addName,
  onAdd,
  onWrite,
  saving,
}: VariantProps) => (
  <div className={cn(NOTICE_CLASS, "gap-0 p-0 font-medium whitespace-nowrap")}>
    <button
      aria-disabled={saving ? true : undefined}
      aria-label={addName}
      className="hover:bg-accent focus-visible:ring-ring/50 flex items-center gap-1.5 rounded-l-2xl py-1.5 pr-2.5 pl-3 outline-none focus-visible:ring-2"
      onClick={onAdd}
      type="button"
    >
      {addLabel}
      {addKeys === undefined || saving ? null : (
        <span className={KEYS}>{addKeys}</span>
      )}
    </button>
    <span aria-hidden="true" className="bg-border h-3.5 w-px shrink-0" />
    <button
      className="hover:bg-accent focus-visible:ring-ring/50 flex items-center gap-1.5 rounded-r-2xl py-1.5 pr-3 pl-2.5 outline-none focus-visible:ring-2"
      onClick={onWrite}
      type="button"
    >
      Add note
    </button>
  </div>
);

/** B: Add to Shelf, with a small note button set against its right end, as one control. */
const SplitPill = ({
  addLabel,
  addName,
  onAdd,
  onWrite,
  saving,
}: VariantProps) => (
  <div className="flex items-center gap-0.5">
    <Button
      aria-disabled={saving ? true : undefined}
      aria-label={addName}
      onClick={onAdd}
      size="pill-sm"
      variant="overlay"
    >
      {addLabel}
    </Button>
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          aria-label="Add a Note"
          onClick={onWrite}
          size="icon-round-xs"
          variant="overlay"
        >
          <HugeiconsIcon icon={NoteEditIcon} strokeWidth={2} />
        </Button>
      </TooltipTrigger>
      <TooltipContent>Add a Note</TooltipContent>
    </Tooltip>
  </div>
);

/** The actions over the picture, by the style the scenes name. C has none: its keys are in the caption under the picture. */
export const VariantActions = ({
  variant,
  ...props
}: VariantProps & { readonly variant: PreviewStyle }) => {
  if (variant === "receipt") {
    return <ReceiptPill {...props} />;
  }

  return variant === "split" ? <SplitPill {...props} /> : null;
};

/** C: a quiet line under the picture with what the keys do; clicking the picture writes a note, ⋯ holds the rest. */
export const KeysCaption = ({
  addKeys,
  saving,
}: {
  readonly addKeys: string | undefined;
  readonly saving: boolean;
}) => (
  <p className="bg-popover text-muted-foreground shrink-0 px-3 py-1.5 text-center text-xs">
    {saving ? (
      "Saving…"
    ) : (
      <>{addKeys ?? "⇧ ⇧"} Add to Shelf · Click to write a note</>
    )}
  </p>
);
