import { cn } from "cn";
import type * as React from "react";

/**
 * Two buttons as one control on a picture, as the screenshot preview's Add to Shelf │ ✎: one white
 * surface with the overlay's shadow, and a dark rim so its edge shows on a white picture too. Its
 * halves are `overlay-joined` buttons, sized `sm-start` and `icon-sm-end`, with `JoinedButtonsRule`
 * between them.
 */
function JoinedButtons({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="joined-buttons"
      role="group"
      className={cn(
        "inline-flex items-center overflow-hidden rounded-[min(var(--radius-md),12px)] bg-white shadow-md ring-1 ring-black/30",
        className
      )}
      {...props}
    />
  );
}

/** The thin rule between the halves of `JoinedButtons`. */
function JoinedButtonsRule() {
  return (
    <span
      aria-hidden="true"
      data-slot="joined-buttons-rule"
      className="h-4 w-px shrink-0 bg-neutral-900/15"
    />
  );
}

export { JoinedButtons, JoinedButtonsRule };
