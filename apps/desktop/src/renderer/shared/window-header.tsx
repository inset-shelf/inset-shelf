import { cn } from "@inset/ui/lib/utils";
import type { ReactNode } from "react";

import { isMac } from "./platform";

/**
 * The header of Inset's titled windows, Settings and the drawing window, so
 * both look alike: 48 points tall (WINDOW_HEADER_DIP) with a rule below. It
 * moves the window and holds the window's own buttons: the traffic lights at
 * its left on macOS, the caption buttons at its right on Windows.
 */
export const WindowHeader = ({
  children,
}: {
  readonly children: ReactNode;
}) => (
  <header
    className={cn(
      "drag-region caption-clear relative flex h-12 shrink-0 items-center gap-1.5 border-b",
      isMac ? "pl-20" : "pl-4"
    )}
  >
    {children}
  </header>
);

/**
 * The window's name, and under it a quieter line for what it acts on, each
 * cut to one line: centred like a Mac window's, clear of the traffic lights
 * at both ends, or at the left as a Windows title is.
 */
export const WindowTitle = ({
  children,
  detail,
}: {
  readonly children: ReactNode;
  readonly detail?: string;
}) => (
  <div
    className={cn(
      "pointer-events-none flex min-w-0 flex-col",
      isMac ? "absolute inset-x-20 items-center text-center" : "mr-auto"
    )}
  >
    <h1 className="max-w-full truncate text-sm leading-tight font-medium">
      {children}
    </h1>
    {detail === undefined ? null : (
      <p className="text-muted-foreground max-w-full truncate text-xs leading-tight">
        {detail}
      </p>
    )}
  </div>
);
