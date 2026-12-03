import { cn } from "cn";
import { ContextMenu as ContextMenuPrimitive } from "radix-ui";
import * as React from "react";

import { answerMenuKey, holdMenuOpen } from "@/lib/menu-keys";

import { ITEM } from "./menu-classes";

const CONTENT =
  "bg-popover text-popover-foreground ring-foreground/10 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 z-50 max-h-(--radix-context-menu-content-available-height) max-w-(--radix-context-menu-content-available-width) min-w-48 origin-(--radix-context-menu-content-transform-origin) overflow-x-hidden overflow-y-auto rounded-lg p-1 shadow-md ring-1 duration-100";

/** A menu on right-click, or the context-menu key; main holds back the menu bar's keys while it is open (lib/menu-keys.ts). */
function ContextMenu({
  onOpenChange,
  ...props
}: React.ComponentProps<typeof ContextMenuPrimitive.Root>) {
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => (open ? holdMenuOpen() : undefined), [open]);

  return (
    <ContextMenuPrimitive.Root
      data-slot="context-menu"
      onOpenChange={(next) => {
        setOpen(next);
        onOpenChange?.(next);
      }}
      {...props}
    />
  );
}

function ContextMenuTrigger(
  props: React.ComponentProps<typeof ContextMenuPrimitive.Trigger>
) {
  return (
    <ContextMenuPrimitive.Trigger data-slot="context-menu-trigger" {...props} />
  );
}

function ContextMenuContent({
  className,
  collisionPadding = 6,
  onKeyDown,
  onKeyDownCapture,
  ...props
}: React.ComponentProps<typeof ContextMenuPrimitive.Content>) {
  return (
    <ContextMenuPrimitive.Portal>
      <ContextMenuPrimitive.Content
        data-slot="context-menu-content"
        collisionPadding={collisionPadding}
        className={cn(CONTENT, className)}
        // The menu's keys are its own: Delete or a tool's letter never reaches the page behind it.
        onKeyDown={(event) => {
          onKeyDown?.(event);
          event.stopPropagation();
        }}
        onKeyDownCapture={(event) => {
          onKeyDownCapture?.(event);
          answerMenuKey(event);
        }}
        {...props}
      />
    </ContextMenuPrimitive.Portal>
  );
}

function ContextMenuItem({
  className,
  ...props
}: React.ComponentProps<typeof ContextMenuPrimitive.Item>) {
  return (
    <ContextMenuPrimitive.Item
      data-slot="context-menu-item"
      className={cn(ITEM, className)}
      {...props}
    />
  );
}

export { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger };
