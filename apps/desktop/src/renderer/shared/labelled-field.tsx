import { Delete02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import type { KeyboardEvent, ReactNode, RefObject } from "react";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Truncated } from "@/shared/clamp";

/** What a part of details takes to put its stops in a Tab order of its caller's. */
export interface TabKeys {
  readonly ref: RefObject<HTMLElement | null>;
  readonly onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

/**
 * A labelled part of an item's details, and of a note still being captured; the label is small
 * and quiet, like a section name in the list, with the part's own action at its end.
 */
export const Field = ({
  action,
  children,
  icon,
  label,
  tab,
}: {
  readonly label: string;
  readonly icon: Parameters<typeof HugeiconsIcon>[0]["icon"];
  readonly children: ReactNode;
  readonly action?: ReactNode;
  readonly tab?: TabKeys;
}) => (
  <section {...tab} aria-label={label} className="flex flex-col gap-1.5">
    <div className="flex h-6 items-center gap-1.5">
      <HugeiconsIcon
        className="text-muted-foreground shrink-0"
        icon={icon}
        size={13}
      />
      <h3 className="text-muted-foreground min-w-0 flex-1 text-xs font-medium">
        <Truncated className="block" text={label} />
      </h3>
      {action}
    </div>
    {children}
  </section>
);

/**
 * A field's remove, at the end of its label: the app's delete icon, named by its tooltip. Not ✕,
 * which in Quick Capture means only Close.
 */
export const FieldRemove = ({
  label,
  onRemove,
}: {
  /** "Remove due date". */
  readonly label: string;
  readonly onRemove: () => void;
}) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <Button
        aria-label={label}
        onClick={onRemove}
        size="icon-xs"
        type="button"
        variant="ghost"
      >
        <HugeiconsIcon icon={Delete02Icon} />
      </Button>
    </TooltipTrigger>
    <TooltipContent>{label}</TooltipContent>
  </Tooltip>
);
