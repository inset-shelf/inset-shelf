import type { CodeEditor } from "@shared/code-editors";
import type { DetailField, ShelfCommand } from "@shared/contracts";
import { parseSearch } from "@shared/due";
import type { ShortcutId, ShortcutMap } from "@shared/keybindings";
import { itemMenu, pickedMenu, shelfMenu } from "@shared/menus";
import type { MenuChoice, MenuEntry } from "@shared/menus";
import { groupItems, isArchived } from "@shared/shelf";
import type { ItemId, ShelfDoc, ShelfItem } from "@shared/shelf";

/**
 * What a palette action runs: a menu choice or a menu-bar command, as the
 * shelf already carries them out, or a window main opens.
 */
export type PaletteRun =
  | { readonly kind: "menu"; readonly choice: MenuChoice }
  | { readonly kind: "command"; readonly command: ShelfCommand }
  | { readonly kind: "main"; readonly call: "attachFiles" | "newDrawing" };

export interface PaletteAction {
  /** Unique among the palette's rows: the same label can do two things, as Archive does. */
  readonly key: string;
  readonly label: string;
  /** The keys that run it without the palette, as the menus show them; null when it has none. */
  readonly accelerator: string | null;
  readonly destructive: boolean;
  readonly run: PaletteRun;
}

export interface PaletteGroup {
  readonly heading: string;
  readonly actions: readonly PaletteAction[];
}

/** The palette's actions: the ones for the items in hand, shown first, then the shelf's own. */
export interface PaletteActions {
  /** The picked items' or the selected item's; null with neither. */
  readonly target: PaletteGroup | null;
  readonly shelf: PaletteGroup;
}

/** What the shelf holds when the palette opens: the actions depend on it. */
export interface PaletteContext {
  readonly doc: ShelfDoc;
  readonly mac: boolean;
  readonly keys: ShortcutMap;
  /** The item selected in the list, if any. */
  readonly selected: ShelfItem | null;
  /** Items picked together; with several, the palette acts on them instead. */
  readonly picked: readonly ShelfItem[];
  /** Where there is no menu bar, the shelf's menu holds Float on Top and the tutorial. */
  readonly windowMenu: { readonly floatOnTop: boolean } | null;
  readonly editors: readonly CodeEditor[];
  readonly chatLookups: boolean;
  /** The open items from the window the shelf opened beside, which `from:here` keeps. */
  readonly here: readonly ItemId[];
}

/** A menu's entries as palette actions: a submenu's entries carry its label, as "Move to Later". */
const fromMenu = (
  entries: readonly MenuEntry[],
  prefix: string,
  scope: string
): readonly PaletteAction[] =>
  entries.flatMap((entry): readonly PaletteAction[] => {
    if (entry.kind === "group") {
      return fromMenu(entry.entries, `${prefix}${entry.label} `, scope);
    }

    if (entry.kind !== "choice" || !entry.enabled) {
      return [];
    }

    const label = `${prefix}${entry.label}`;

    return [
      {
        accelerator: entry.accelerator ?? null,
        destructive: entry.destructive === true,
        key: `${scope}:${label}`,
        label,
        run: { choice: entry.choice, kind: "menu" },
      },
    ];
  });

const FIELDS: readonly (readonly [DetailField, string])[] = [
  ["description", "Add Description"],
  ["steps", "Add Next Steps"],
  ["due", "Set Due…"],
];

/** The menu bar's Item entries an item's own menu doesn't hold. */
const itemExtras = (keys: ShortcutMap): readonly PaletteAction[] => [
  ...FIELDS.map(([field, label]): PaletteAction => ({
    accelerator: keys[field],
    destructive: false,
    key: `item:${label}`,
    label,
    run: { command: { field, kind: "field" }, kind: "command" },
  })),
  {
    accelerator: null,
    destructive: false,
    key: "item:Link Window…",
    label: "Link Window…",
    run: { command: { action: "linkWindow", kind: "item" }, kind: "command" },
  },
];

/** The menu bar's File and Edit entries the shelf's own menu leaves out. */
const shelfExtras = (context: PaletteContext): readonly PaletteAction[] => {
  const { doc, keys } = context;

  const action = (
    id: ShortcutId,
    label: string,
    run: PaletteRun
  ): PaletteAction => ({
    accelerator: keys[id],
    destructive: false,
    key: `shelf:${label}`,
    label,
    run,
  });

  const checked = doc.items.some(
    (item) =>
      !isArchived(item) && item.sectionId === doc.activeSectionId && item.done
  );

  return [
    action("newNote", "New Note", {
      command: { kind: "newNote" },
      kind: "command",
    }),
    action("newSection", "New Section", {
      choice: { kind: "newSection" },
      kind: "menu",
    }),
    action("newDrawing", "New Drawing…", { call: "newDrawing", kind: "main" }),
    action("newWindowLink", "New Window Link…", {
      choice: { kind: "newWindowLink" },
      kind: "menu",
    }),
    action("attachFiles", "Attach Files…", {
      call: "attachFiles",
      kind: "main",
    }),
    action("takeScreenshot", "Take Screenshot…", {
      command: { kind: "takeScreenshot" },
      kind: "command",
    }),
    action("find", "Search the Shelf", {
      command: { kind: "find" },
      kind: "command",
    }),
    ...(checked
      ? [
          {
            accelerator: null,
            destructive: false,
            key: "shelf:Archive Checked Items",
            label: "Archive Checked Items",
            run: {
              choice: { kind: "clearDone", sectionId: doc.activeSectionId },
              kind: "menu",
            },
          } satisfies PaletteAction,
        ]
      : []),
    action("shortcuts", "Keyboard Shortcuts", {
      choice: { kind: "shortcuts" },
      kind: "menu",
    }),
  ];
};

/** Choices the palette lists once, from its own rows, or never: itself. */
const LISTED_ELSEWHERE = new Set<MenuChoice["kind"]>([
  "commandPalette",
  "newSection",
]);

/** The picked items' actions when several are picked, else the one item's in hand; null with none. */
const targetGroup = (context: PaletteContext): PaletteGroup | null => {
  const { doc, keys, picked } = context;

  if (picked.length > 1) {
    return {
      actions: fromMenu(pickedMenu(picked, doc, keys), "", "picked"),
      heading: `${picked.length} Picked Items`,
    };
  }

  const item = context.selected ?? picked[0] ?? null;

  if (item === null) {
    return null;
  }

  const menu = itemMenu(
    item,
    doc,
    context.mac,
    "row",
    keys,
    context.editors,
    context.chatLookups
  );

  return {
    actions: [...fromMenu(menu, "", "item"), ...itemExtras(keys)],
    heading: "Selected Item",
  };
};

/**
 * The actions that make sense now: the picked items' or the selected item's
 * first, as their menus offer them, then the shelf's own. Each shows the
 * user's keys for it.
 */
export const paletteActions = (context: PaletteContext): PaletteActions => {
  const shelf = [
    ...shelfExtras(context),
    ...fromMenu(
      shelfMenu(context.windowMenu, context.keys),
      "",
      "shelf"
    ).filter(
      (action) =>
        action.run.kind !== "menu" ||
        !LISTED_ELSEWHERE.has(action.run.choice.kind)
    ),
  ];

  return {
    shelf: { actions: shelf, heading: "Shelf" },
    target: targetGroup(context),
  };
};

/** Whether every word typed is in the label, in any case and order. */
const labelMatches = (label: string, query: string): boolean => {
  const words = query.toLocaleLowerCase().split(/\s+/u).filter(Boolean);
  const text = label.toLocaleLowerCase();

  return words.every((word) => text.includes(word));
};

/** The group with only the actions whose labels hold every word typed; null when none do. */
export const matchActions = (
  group: PaletteGroup | null,
  query: string
): PaletteGroup | null => {
  const actions =
    group?.actions.filter((action) => labelMatches(action.label, query)) ?? [];

  return group === null || actions.length === 0 ? null : { ...group, actions };
};

export interface PaletteItem {
  readonly item: ShelfItem;
  readonly section: string;
}

/** The open items the shelf's own search finds for the query, across every section, in shelf order; `from:here` keeps `here`'s. */
export const matchItems = (
  { doc, here }: PaletteContext,
  query: string,
  now: Date,
  home: string | null
): readonly PaletteItem[] => {
  const fromHere = parseSearch(query).here;

  return groupItems(doc, query, now, null, home).flatMap((group) =>
    group.items.flatMap((item) =>
      fromHere && !here.includes(item.id)
        ? []
        : [{ item, section: group.section.name }]
    )
  );
};
