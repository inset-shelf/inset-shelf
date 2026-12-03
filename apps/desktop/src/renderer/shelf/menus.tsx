import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "@inset/ui/lib/utils";
import type { CodeEditor } from "@shared/code-editors";
import { COLOR_HEX, isHexColor } from "@shared/colors";
import type { ShortcutMap } from "@shared/keybindings";
import {
  COLOR_NAMES,
  itemMenu,
  menuChoiceForKey,
  pickedMenu,
  sectionMenu,
  shelfMenuKeys,
  shelfMenu,
} from "@shared/menus";
import type {
  ItemMenuPlace,
  MenuChoice,
  MenuEntry,
  MenuKey,
} from "@shared/menus";
import { COLORS } from "@shared/shelf";
import type { ItemId, SectionId, ShelfDoc } from "@shared/shelf";
import { use, useState } from "react";
import type { ComponentProps, KeyboardEvent, ReactNode } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSwatchItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ANY_COLOR } from "@/shared/color-popover";
import { isMac } from "@/shared/platform";

import { ChatLookups } from "./chat-lookups";
import { KnownEditors } from "./known-editors";
import { useShortcuts } from "./use-shortcuts";

type ColorsEntry = Extract<MenuEntry, { readonly kind: "colors" }>;

type GroupEntry = Extract<MenuEntry, { readonly kind: "group" }>;

const RING = "ring-foreground ring-offset-popover ring-2 ring-offset-1";

/** The colours as one row of swatches, without a heading; the item's own is ringed. The last picks any colour, and shows the item's when it has one. */
const ColorRow = ({
  entry,
  onChoose,
}: {
  readonly entry: ColorsEntry;
  readonly onChoose: (choice: MenuChoice) => void;
}) => {
  const custom =
    entry.current !== null && isHexColor(entry.current) ? entry.current : null;

  return (
    // The swatches speak for themselves; the label is for assistive technology.
    <DropdownMenuGroup aria-label={entry.label}>
      <div className="flex items-center justify-between px-1 py-0.5">
        {COLORS.map((color) => (
          <DropdownMenuSwatchItem
            aria-label={COLOR_NAMES[color]}
            key={color}
            onSelect={() => {
              onChoose({ color, id: entry.id, kind: "setColor" });
            }}
            title={COLOR_NAMES[color]}
          >
            <span
              className={cn(
                "size-3.5 rounded-full bg-(--swatch)",
                entry.current === color && RING
              )}
              style={{ "--swatch": COLOR_HEX[color] }}
            />
          </DropdownMenuSwatchItem>
        ))}
        <DropdownMenuSwatchItem
          aria-label="No Colour"
          onSelect={() => {
            onChoose({ color: null, id: entry.id, kind: "setColor" });
          }}
          title="No Colour"
        >
          <span
            className={cn(
              "border-muted-foreground size-3.5 rounded-full border border-dashed",
              entry.current === null && RING
            )}
          />
        </DropdownMenuSwatchItem>
        <DropdownMenuSwatchItem
          aria-label="Custom Colour…"
          onSelect={() => {
            onChoose({ id: entry.id, kind: "pickColor" });
          }}
          title="Custom Colour…"
        >
          <span
            className={cn(
              "size-3.5 rounded-full",
              custom === null
                ? "bg-(image:--swatch)"
                : cn("bg-(--swatch)", RING)
            )}
            style={{ "--swatch": custom ?? ANY_COLOR }}
          />
        </DropdownMenuSwatchItem>
      </div>
    </DropdownMenuGroup>
  );
};

/**
 * A menu's entries. A group (the sections to move to) is one entry that
 * turns the menu into its list, since a submenu has no room beside the shelf.
 */
const Entries = ({
  entries,
  onChoose,
  onOpenGroup,
}: {
  readonly entries: readonly MenuEntry[];
  readonly onChoose: (choice: MenuChoice) => void;
  readonly onOpenGroup: (group: GroupEntry) => void;
}): ReactNode =>
  entries.map((entry, index) => {
    switch (entry.kind) {
      case "separator": {
        // Separators have no identity of their own; their place is stable.
        // oxlint-disable-next-line react/no-array-index-key
        return <DropdownMenuSeparator key={`separator-${index}`} />;
      }

      case "group": {
        return (
          <DropdownMenuItem
            // → opens it, as it would a submenu (MenuContent).
            data-menu-group={entry.label}
            key={entry.label}
            onSelect={(event) => {
              // The menu stays open and shows the group's entries instead.
              event.preventDefault();
              onOpenGroup(entry);
            }}
          >
            {entry.label}
            <HugeiconsIcon className="ml-auto" icon={ArrowRight01Icon} />
          </DropdownMenuItem>
        );
      }

      case "colors": {
        return <ColorRow entry={entry} key="colors" onChoose={onChoose} />;
      }

      case "choice": {
        return (
          <DropdownMenuItem
            disabled={!entry.enabled}
            key={entry.label}
            onSelect={() => {
              onChoose(entry.choice);
            }}
            shortcut={entry.accelerator}
            variant={entry.destructive === true ? "destructive" : "default"}
          >
            {/* A section to move to may be too long to show whole. */}
            <span
              className="truncate"
              title={
                entry.choice.kind === "moveTo" ||
                entry.choice.kind === "moveMany"
                  ? entry.label
                  : undefined
              }
            >
              {entry.label}
            </span>
            {entry.checked === true ? (
              <HugeiconsIcon className="ml-auto" icon={Tick02Icon} />
            ) : null}
          </DropdownMenuItem>
        );
      }

      default: {
        return null;
      }
    }
  });

/** Focus stays where a choice put it (a note being edited, the note field), never back on the button with its ring. */
const keepFocus = (event: Event): void => {
  event.preventDefault();
};

/**
 * A menu's content, showing one group's entries in place when it is opened.
 * With `onKey`, the keys its entries show, and its unseen `keys`, run them
 * for the menu's item from any page of the menu, "Move to" included,
 * whichever entry is highlighted. Return and Space choose the highlighted
 * entry, on either page.
 */
const MenuContent = ({
  entries,
  keys,
  onChoose,
  onKey,
  ...props
}: {
  readonly entries: readonly MenuEntry[];
  readonly keys?: readonly MenuKey[];
  readonly onChoose: (choice: MenuChoice) => void;
  readonly onKey?: (choice: MenuChoice) => void;
} & Omit<ComponentProps<typeof DropdownMenuContent>, "children">) => {
  const [group, setGroup] = useState<GroupEntry | null>(null);

  const onKeyDownCapture = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === "ArrowLeft" && group !== null) {
      event.preventDefault();
      event.stopPropagation();
      setGroup(null);

      return;
    }

    // → belongs to "Move to" while it is highlighted or open: it opens the list.
    const highlighted =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>("[data-menu-group]")?.dataset
            .menuGroup
        : undefined;

    if (
      event.key === "ArrowRight" &&
      (group !== null || highlighted !== undefined)
    ) {
      event.preventDefault();
      event.stopPropagation();
      setGroup(
        (current) =>
          current ??
          entries.find(
            (entry): entry is GroupEntry =>
              entry.kind === "group" && entry.label === highlighted
          ) ??
          null
      );

      return;
    }

    const choice =
      onKey === undefined
        ? null
        : menuChoiceForKey(entries, event, isMac, keys);

    if (choice !== null) {
      event.preventDefault();
      event.stopPropagation();
      onKey?.(choice);
    }
  };

  return (
    <DropdownMenuContent
      // Each page places itself again, so a taller page never ends up clipped.
      key={group?.label ?? ""}
      onCloseAutoFocus={keepFocus}
      onKeyDownCapture={onKeyDownCapture}
      {...props}
    >
      {group === null ? (
        <Entries entries={entries} onChoose={onChoose} onOpenGroup={setGroup} />
      ) : (
        <>
          <DropdownMenuItem
            onSelect={(event) => {
              event.preventDefault();
              setGroup(null);
            }}
          >
            <HugeiconsIcon icon={ArrowLeft01Icon} />
            Back
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>{group.label}</DropdownMenuLabel>
          <Entries
            entries={group.entries}
            onChoose={onChoose}
            onOpenGroup={setGroup}
          />
        </>
      )}
    </DropdownMenuContent>
  );
};

/** Where a menu opens: under a ⋯ button, or at the pointer for a right-click (no size). */
export interface MenuAnchor {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly align: "start" | "end";
}

/** What a right-click was on. */
export type MenuTarget =
  | {
      readonly kind: "item";
      readonly id: ItemId;
      readonly place: ItemMenuPlace;
    }
  | { readonly kind: "items"; readonly ids: readonly ItemId[] }
  | { readonly kind: "section"; readonly id: SectionId }
  | { readonly kind: "shelf" };

export interface OpenMenu extends MenuAnchor {
  readonly target: MenuTarget;
}

/** Without a menu bar, the shelf's own menu holds Float on Top and Help. */
const windowMenu = (floatOnTop: boolean) => (isMac ? null : { floatOnTop });

/** The entries for a target, or null once it is gone. */
const entriesFor = (
  target: MenuTarget,
  doc: ShelfDoc,
  floatOnTop: boolean,
  keys: ShortcutMap,
  editors: readonly CodeEditor[],
  chatLookups: boolean
): readonly MenuEntry[] | null => {
  if (target.kind === "shelf") {
    return shelfMenu(windowMenu(floatOnTop), keys);
  }

  if (target.kind === "items") {
    const items = doc.items.filter((item) => target.ids.includes(item.id));

    return items.length === 0 ? null : pickedMenu(items, doc, keys);
  }

  if (target.kind === "section") {
    const section = doc.sections.find(
      (candidate) => candidate.id === target.id
    );

    return section === undefined ? null : sectionMenu(section, doc);
  }

  const item = doc.items.find((candidate) => candidate.id === target.id);

  return item === undefined
    ? null
    : itemMenu(item, doc, isMac, target.place, keys, editors, chatLookups);
};

/**
 * One menu for every right-click and every item's ⋯, opened at an anchor the
 * shelf reports. Not modal, so a dialog it opens (deleting a section) never
 * leaves the page unclickable. An item's menu belongs to its item: the keys
 * it shows act on that item while it is open, never on another one, and the
 * shelf puts focus back (`onClosed`) once it has gone.
 */
export const PointerMenu = ({
  doc,
  floatOnTop,
  isOpener,
  menu,
  onChoose,
  onClose,
  onClosed,
}: {
  readonly menu: OpenMenu | null;
  readonly doc: ShelfDoc;
  readonly floatOnTop: boolean;
  /** Whether the button opened the menu: a press on it is not one outside, and its click closes the menu. */
  readonly isOpener: (button: Element | null) => boolean;
  readonly onChoose: (choice: MenuChoice) => void;
  readonly onClose: () => void;
  /** The menu has left the page, by Escape, a click elsewhere or a choice. */
  readonly onClosed: () => void;
}) => {
  const keys = useShortcuts();
  const editors = use(KnownEditors);
  const chatLookups = use(ChatLookups);

  const entries =
    menu === null
      ? null
      : entriesFor(menu.target, doc, floatOnTop, keys, editors, chatLookups);

  const onKey = (choice: MenuChoice): void => {
    onChoose(choice);
    onClose();
  };

  return (
    <DropdownMenu
      modal={false}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      open={entries !== null}
    >
      <DropdownMenuTrigger asChild>
        <span
          aria-hidden="true"
          className="pointer-events-none fixed top-(--y) left-(--x) h-(--h) w-(--w)"
          style={{
            "--h": `${menu?.height ?? 0}px`,
            "--w": `${menu?.width ?? 0}px`,
            "--x": `${menu?.x ?? 0}px`,
            "--y": `${menu?.y ?? 0}px`,
          }}
        />
      </DropdownMenuTrigger>
      {entries === null ? null : (
        <MenuContent
          align={menu?.align ?? "start"}
          entries={entries}
          keys={menu?.target.kind === "shelf" ? shelfMenuKeys(keys) : undefined}
          // A new target starts on the first page of its menu.
          key={
            menu === null
              ? ""
              : `${menu.target.kind}-${"id" in menu.target ? menu.target.id : ""}-${menu.x}-${menu.y}`
          }
          onChoose={onChoose}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            onClosed();
          }}
          // Both the press and the focus it gives the button would close the menu.
          onInteractOutside={(event) => {
            const { target } = event;

            if (
              isOpener(
                target instanceof Element ? target.closest("button") : null
              )
            ) {
              event.preventDefault();
            }
          }}
          onKey={onKey}
          // A quick right-click lets go over the menu while it slides in under the pointer; that never chooses an entry.
          onPointerUpCapture={(event) => {
            if (event.button === 2) {
              event.stopPropagation();
            }
          }}
          sideOffset={menu?.height === 0 ? 2 : 4}
        />
      )}
    </DropdownMenu>
  );
};

/**
 * The ⋯ at the top: start a section, Settings, and on Windows Float on Top
 * and Help. Not modal, like the right-click menu, so the new section's name
 * field takes the keyboard while the menu fades out.
 */
export const ShelfMenu = ({
  children,
  floatOnTop,
  onChoose,
}: {
  readonly children: ReactNode;
  readonly floatOnTop: boolean;
  readonly onChoose: (choice: MenuChoice) => void;
}) => {
  const keys = useShortcuts();
  const [open, setOpen] = useState(false);

  return (
    <DropdownMenu modal={false} onOpenChange={setOpen} open={open}>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <MenuContent
        align="end"
        entries={shelfMenu(windowMenu(floatOnTop), keys)}
        keys={shelfMenuKeys(keys)}
        onChoose={onChoose}
        onKey={(choice) => {
          setOpen(false);
          onChoose(choice);
        }}
      />
    </DropdownMenu>
  );
};

export interface AddActions {
  readonly attachFiles: () => void;
  readonly newDrawing: () => void;
  readonly newWindowLink: () => void;
  /** Only where a screenshot can be taken from the card (Quick Capture). */
  readonly takeScreenshot?: () => void;
  /** Only where the note can carry details before it is saved (Quick Capture). */
  readonly details?: {
    readonly description: () => void;
    readonly due: () => void;
    readonly steps: () => void;
  };
}

/** The "+" in the note field opens upward, above the field, so it never covers it; closing it goes back to the field. */
export const AddMenu = ({
  actions,
  children,
  onClosed,
}: {
  readonly actions: AddActions;
  readonly children: ReactNode;
  readonly onClosed: () => void;
}) => {
  const keys = useShortcuts();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onClosed();
        }}
        side="top"
      >
        <DropdownMenuItem
          onSelect={() => {
            actions.attachFiles();
          }}
          shortcut={keys.attachFiles ?? undefined}
        >
          Attach Files
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            actions.newDrawing();
          }}
          shortcut={keys.newDrawing ?? undefined}
        >
          New Drawing
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            actions.newWindowLink();
          }}
          shortcut={keys.newWindowLink ?? undefined}
        >
          New Window Link…
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
