/** A menu entry, the same in every kind of menu. */
export const ITEM =
  "focus:bg-accent focus:text-accent-foreground data-[state=open]:bg-accent relative flex w-full cursor-default items-center gap-2 rounded-md px-2 py-1.25 text-sm outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground focus:[&_svg:not([class*='text-'])]:text-accent-foreground";

/** Deleting: red text and mark, on a red tint when focused. */
export const DESTRUCTIVE =
  "text-destructive focus:bg-destructive/10 focus:text-destructive dark:focus:bg-destructive/20 [&_svg:not([class*='text-'])]:text-destructive focus:[&_svg:not([class*='text-'])]:text-destructive";
