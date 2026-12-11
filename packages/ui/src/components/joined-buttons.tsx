import { cn } from "cn";
import type * as React from "react";

/**
 * Two buttons as one control on a picture, as the screenshot preview's Add to Shelf │ ✎: one white
 * surface with no rim or shadow; the picture darkens under it so its edge shows. Its
 * halves are `overlay-joined` buttons, sized `sm-start` and `icon-sm-end`, with `JoinedButtonsRule`
 * between them.
 */
function JoinedButtons({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="joined-buttons"
      role="group"
      className={cn(
        "inline-flex items-center overflow-hidden rounded-[min(var(--radius-md),12px)] bg-white",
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
