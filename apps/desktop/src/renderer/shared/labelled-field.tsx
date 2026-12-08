import { HugeiconsIcon } from "@hugeicons/react";
import type { KeyboardEvent, ReactNode, RefObject } from "react";

import { Truncated } from "@/shared/clamp";

/** What a part of details takes to put its stops in a Tab order of its caller's. */
export interface TabKeys {
  readonly ref: RefObject<HTMLElement | null>;
  readonly onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

/**
 * A labelled part of an item's details, and of Quick Capture's linked windows; the label is small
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
