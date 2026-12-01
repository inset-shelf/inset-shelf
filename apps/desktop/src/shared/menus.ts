import { resolveShortcuts } from "./keybindings";
import type { ShortcutId, ShortcutMap } from "./keybindings";
import { hasDetails, isArchived, sourceLines } from "./shelf";
import type {
  ItemColor,
  ItemId,
  Section,
  SectionId,
  ShelfDoc,
  ShelfItem,
} from "./shelf";
import { openingApp } from "./web-source";

export type MenuChoice =
  | { readonly kind: "selectSection"; readonly id: SectionId }
  /** Several picked items at once. */
  | { readonly kind: "copyList"; readonly ids: readonly ItemId[] }
  | { readonly kind: "toggleMany"; readonly ids: readonly ItemId[] }
  | { readonly kind: "archiveMany"; readonly ids: readonly ItemId[] }
  | { readonly kind: "removeMany"; readonly ids: readonly ItemId[] }
  | {
      readonly kind: "moveMany";
      readonly ids: readonly ItemId[];
      readonly sectionId: SectionId;
    }
  | { readonly kind: "clearDone"; readonly sectionId: SectionId }
  | { readonly kind: "renameSection"; readonly id: SectionId }
  | { readonly kind: "removeSection"; readonly id: SectionId }
  | { readonly kind: "newSection" }
  | { readonly kind: "newWindowLink" }
  | { readonly kind: "openArchive" }
  | { readonly kind: "shortcuts" }
  | { readonly kind: "openSettings" }
  | { readonly kind: "setFloatOnTop"; readonly on: boolean }
  | { readonly kind: "openHelp" }
  /** The tutorial's checklist comes back (Windows, where there is no Help menu). */
  | { readonly kind: "gettingStarted" }
  /** The tutorial's walkthrough (Windows, where there is no Help menu). */
  | { readonly kind: "showMeAround" }
  /** What's new comes back (Windows, where there is no Help menu). */
  | { readonly kind: "whatsNew" }
  /** Every release's changes, in the Changelog window (Windows, where there is no Help menu). */
  | { readonly kind: "changelog" }
  | { readonly kind: "copy"; readonly id: ItemId }
  | { readonly kind: "copyWithLink"; readonly id: ItemId }
  /** The window title, app and address an item came from, whole, as text. */
  | { readonly kind: "copySource"; readonly id: ItemId }
  | { readonly kind: "copyDetails"; readonly id: ItemId }
  /** The details view: every field, for editing. */
  | { readonly kind: "details"; readonly id: ItemId }
  /** Opens an image large, ready to draw on. */
  | { readonly kind: "open"; readonly id: ItemId }
  /** Opens the page or desktop app an item came from. */
  | { readonly kind: "openSource"; readonly id: ItemId }
  | {
      readonly kind: "setColor";
      readonly id: ItemId;
      readonly color: ItemColor | null;
    }
  | { readonly kind: "edit"; readonly id: ItemId }
  | { readonly kind: "toggleDone"; readonly id: ItemId }
  | { readonly kind: "archive"; readonly id: ItemId }
  | { readonly kind: "remove"; readonly id: ItemId }
  | {
      readonly kind: "moveTo";
      readonly id: ItemId;
      readonly sectionId: SectionId;
    };

/**
 * A mark before an entry, where it helps tell the actions apart at a glance
 * (src/renderer/shelf/menus.tsx draws it). Lists of sections have none.
 */
export type MenuIcon =
  | "addHere"
  | "archive"
  | "clear"
  | "newSection"
  | "windowLink"
  | "keyboard"
  | "details"
  | "settings"
  | "float"
  | "help"
  | "checklist"
  | "tour"
  | "whatsNew"
  | "changelog"
  | "copy"
  | "link"
  | "open"
  | "annotate"
  | "edit"
  | "check"
  | "move"
  | "delete";

export type MenuEntry =
  | { readonly kind: "separator" }
  /** Entries in a submenu under this label, such as the sections to move to. */
  | {
      readonly kind: "group";
      readonly label: string;
      readonly icon?: MenuIcon;
      readonly entries: readonly MenuEntry[];
    }
  | {
      readonly kind: "choice";
      readonly label: string;
      readonly icon?: MenuIcon;
      readonly choice: MenuChoice;
      readonly enabled: boolean;
      /** Deletes something: shown in red. */
      readonly destructive?: boolean;
      /** The shelf's own key for this action, shown at the right edge. */
      readonly accelerator?: string;
      /** A setting that is on, ticked at the right edge. */
      readonly checked?: boolean;
    }
  /** A row of colour swatches, the item's colour marked, and one to clear it. */
  | {
      readonly kind: "colors";
      readonly label: string;
      readonly id: ItemId;
      readonly current: ItemColor | null;
    };

const SEPARATOR: MenuEntry = { kind: "separator" };

/** The defaults, for callers that don't pass the user's keys; ⌘ is written the same on every system. */
const DEFAULT_KEYS = resolveShortcuts({}, true);

/** A shortcut's keys on its entry; none once the user removed them. */
const keyOf = (
  keys: ShortcutMap,
  id: ShortcutId
): { readonly accelerator?: string } => {
  const binding = keys[id];

  return binding === null ? {} : { accelerator: binding };
};

/**
 * The ⋯ at the top of the shelf, and a right-click on empty space: start a
 * section, open Settings. Without a menu bar (`windowMenu`, on Windows) it
 * also holds what the Window and Help menus would: Float on Top and Help.
 */
export const shelfMenu = (
  windowMenu: { readonly floatOnTop: boolean } | null = null,
  keys: ShortcutMap = DEFAULT_KEYS
): readonly MenuEntry[] => [
  {
    ...keyOf(keys, "newSection"),
    choice: { kind: "newSection" },
    enabled: true,
    icon: "newSection",
    kind: "choice",
    label: "New Section",
  },
  {
    ...keyOf(keys, "newWindowLink"),
    choice: { kind: "newWindowLink" },
    enabled: true,
    icon: "windowLink",
    kind: "choice",
    label: "New Window Link…",
  },
  SEPARATOR,
  {
    ...keyOf(keys, "openArchive"),
    choice: { kind: "openArchive" },
    enabled: true,
    icon: "archive",
    kind: "choice",
    label: "Archive",
  },
  SEPARATOR,
  ...(windowMenu === null
    ? []
    : [
        {
          checked: windowMenu.floatOnTop,
          choice: { kind: "setFloatOnTop", on: !windowMenu.floatOnTop },
          enabled: true,
          icon: "float",
          kind: "choice",
          label: "Float on Top",
        } as const,
        SEPARATOR,
      ]),
  {
    ...keyOf(keys, "settings"),
    choice: { kind: "openSettings" },
    enabled: true,
    icon: "settings",
    kind: "choice",
    label: "Settings",
  },
  {
    ...keyOf(keys, "shortcuts"),
    choice: { kind: "shortcuts" },
    enabled: true,
    icon: "keyboard",
    kind: "choice",
    label: "Keyboard Shortcuts",
  },
  ...(windowMenu === null
    ? []
    : [
        {
          choice: { kind: "gettingStarted" },
          enabled: true,
          icon: "checklist",
          kind: "choice",
          label: "Getting Started",
        } as const,
        {
          choice: { kind: "showMeAround" },
          enabled: true,
          icon: "tour",
          kind: "choice",
          label: "Show Me Around",
        } as const,
        {
          choice: { kind: "whatsNew" },
          enabled: true,
          icon: "whatsNew",
          kind: "choice",
          label: "What’s New",
        } as const,
        {
          choice: { kind: "changelog" },
          enabled: true,
          icon: "changelog",
          kind: "choice",
          label: "Changelog",
        } as const,
        {
          choice: { kind: "openHelp" },
          enabled: true,
          icon: "help",
          kind: "choice",
          label: "Inset Shelf Help",
        } as const,
      ]),
];

/** A section's ⋯ and right-click: new items here, rename, clear checked items, delete. */
export const sectionMenu = (
  section: Section,
  doc: ShelfDoc
): readonly MenuEntry[] => [
  ...(section.id === doc.activeSectionId
    ? []
    : [
        {
          choice: { id: section.id, kind: "selectSection" },
          enabled: true,
          icon: "addHere",
          kind: "choice",
          label: "Add Items Here",
        } satisfies MenuEntry,
      ]),
  {
    choice: { id: section.id, kind: "renameSection" },
    enabled: true,
    icon: "edit",
    kind: "choice",
    label: "Rename",
  },
  {
    choice: { kind: "clearDone", sectionId: section.id },
    enabled: doc.items.some(
      (item) => !isArchived(item) && item.sectionId === section.id && item.done
    ),
    icon: "archive",
    kind: "choice",
    label: "Archive Checked",
  },
  SEPARATOR,
  {
    choice: { id: section.id, kind: "removeSection" },
    destructive: true,
    enabled: doc.sections.length > 1,
    icon: "delete",
    kind: "choice",
    label: "Delete Section",
  },
];

const moveTo = (item: ShelfItem, doc: ShelfDoc): readonly MenuEntry[] => {
  const others = doc.sections.filter(
    (section) => section.id !== item.sectionId
  );

  return others.length === 0
    ? []
    : [
        {
          entries: others.map((section): MenuEntry => ({
            choice: { id: item.id, kind: "moveTo", sectionId: section.id },
            enabled: true,
            kind: "choice",
            label: section.name,
          })),
          icon: "move",
          kind: "group",
          label: "Move to",
        },
      ];
};

export const COLOR_NAMES: Readonly<Record<ItemColor, string>> = {
  blue: "Blue",
  gray: "Grey",
  green: "Green",
  orange: "Orange",
  purple: "Purple",
  red: "Red",
  yellow: "Yellow",
};

const copyWithLink = (item: ShelfItem): readonly MenuEntry[] =>
  item.context?.url === null || item.context === null
    ? []
    : [
        {
          choice: { id: item.id, kind: "copyWithLink" },
          enabled: true,
          icon: "link",
          kind: "choice",
          label: "Copy with Link",
        },
      ];

/** Shown where the item knows where it came from: its whole window title, app and address. */
const copySource = (item: ShelfItem): readonly MenuEntry[] =>
  sourceLines(item.context).length === 0
    ? []
    : [
        {
          choice: { id: item.id, kind: "copySource" },
          enabled: true,
          icon: "copy",
          kind: "choice",
          label: "Copy Source",
        },
      ];

/** ⌥⌘C in every Inset app; shown only where it copies more than Copy does. */
const copyDetails = (
  item: ShelfItem,
  keys: ShortcutMap
): readonly MenuEntry[] =>
  hasDetails(item) || (item.context?.url ?? null) !== null
    ? [
        {
          ...keyOf(keys, "copyDetails"),
          choice: { id: item.id, kind: "copyDetails" },
          enabled: true,
          icon: "copy",
          kind: "choice",
          label: "Copy with Details",
        },
      ]
    : [];

/** ⌘O: an image opens to draw on; anything else opens where it came from, if the shelf knows. */
const open = (
  item: ShelfItem,
  mac: boolean,
  keys: ShortcutMap
): readonly MenuEntry[] => {
  if (item.kind === "image") {
    return [
      {
        ...keyOf(keys, "open"),
        choice: { id: item.id, kind: "open" },
        enabled: true,
        icon: "annotate",
        kind: "choice",
        label: "Annotate",
      },
    ];
  }

  const app = openingApp(item.context, mac);

  if (app === null && (item.context?.url ?? null) === null) {
    return [];
  }

  return [
    {
      ...keyOf(keys, "open"),
      choice: { id: item.id, kind: "openSource" },
      enabled: true,
      icon: "open",
      kind: "choice",
      label: app === null ? "Open Page" : `Open in ${app}`,
    },
  ];
};

/** Where an item's menu opens: on its row in the list, or from ⋯ in its details, which have no Details entry. */
export type ItemMenuPlace = "row" | "details";

/**
 * What a right-click on an item offers, with the keys that act on the item
 * while its menu is open. Return and Space choose the highlighted entry
 * there, as in any menu, so no entry shows them.
 */
export const itemMenu = (
  item: ShelfItem,
  doc: ShelfDoc,
  mac = true,
  place: ItemMenuPlace = "row",
  keys: ShortcutMap = DEFAULT_KEYS
): readonly MenuEntry[] => [
  {
    accelerator: "CommandOrControl+C",
    choice: { id: item.id, kind: "copy" },
    enabled: true,
    icon: "copy",
    kind: "choice",
    label: "Copy",
  },
  ...copyDetails(item, keys),
  ...copyWithLink(item),
  ...copySource(item),
  SEPARATOR,
  ...(place === "details"
    ? []
    : [
        {
          accelerator: "Right",
          choice: { id: item.id, kind: "details" },
          enabled: true,
          icon: "details",
          kind: "choice",
          label: "Details",
        } satisfies MenuEntry,
      ]),
  ...open(item, mac, keys),
  {
    choice: { id: item.id, kind: "edit" },
    enabled: true,
    icon: "edit",
    kind: "choice",
    label: item.kind === "text" ? "Edit" : "Edit Caption",
  },
  {
    choice: { id: item.id, kind: "toggleDone" },
    enabled: true,
    icon: "check",
    kind: "choice",
    label: item.done ? "Uncheck" : "Check Off",
  },
  ...moveTo(item, doc),
  SEPARATOR,
  { current: item.color, id: item.id, kind: "colors", label: "Colour" },
  SEPARATOR,
  {
    accelerator: "A",
    choice: { id: item.id, kind: "archive" },
    enabled: true,
    icon: "archive",
    kind: "choice",
    label: "Archive",
  },
  {
    accelerator: "Backspace",
    choice: { id: item.id, kind: "remove" },
    destructive: true,
    enabled: true,
    icon: "delete",
    kind: "choice",
    label: "Delete",
  },
];

/** The menu for several picked items: copy them as a list, check them off, move or delete them. */
export const pickedMenu = (
  items: readonly ShelfItem[],
  doc: ShelfDoc,
  keys: ShortcutMap = DEFAULT_KEYS
): readonly MenuEntry[] => {
  const ids = items.map((item) => item.id);
  const allDone = items.every((item) => item.done);

  const targets = doc.sections.filter(
    (section) => !items.every((item) => item.sectionId === section.id)
  );

  return [
    {
      ...keyOf(keys, "copyAsList"),
      choice: { ids, kind: "copyList" },
      enabled: true,
      icon: "copy",
      kind: "choice",
      label: "Copy as List",
    },
    SEPARATOR,
    {
      choice: { ids, kind: "toggleMany" },
      enabled: true,
      icon: "check",
      kind: "choice",
      label: allDone ? "Uncheck All" : "Check Off All",
    },
    ...(targets.length === 0
      ? []
      : [
          {
            entries: targets.map((section): MenuEntry => ({
              choice: { ids, kind: "moveMany", sectionId: section.id },
              enabled: true,
              kind: "choice",
              label: section.name,
            })),
            icon: "move",
            kind: "group",
            label: "Move to",
          } satisfies MenuEntry,
        ]),
    SEPARATOR,
    {
      accelerator: "A",
      choice: { ids, kind: "archiveMany" },
      enabled: true,
      icon: "archive",
      kind: "choice",
      label: `Archive ${ids.length} Items`,
    },
    {
      accelerator: "Backspace",
      choice: { ids, kind: "removeMany" },
      destructive: true,
      enabled: true,
      icon: "delete",
      kind: "choice",
      label: `Delete ${ids.length} Items`,
    },
  ];
};

/** The parts of a KeyboardEvent a menu reads. */
export interface MenuKeyPress {
  readonly key: string;
  /** The physical key, which macOS keeps when ⌥ turns C into ç. */
  readonly code: string;
  readonly metaKey: boolean;
  readonly ctrlKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
  readonly repeat: boolean;
}

/** The keys an accelerator's last part stands for; ⌫ and Delete both delete, as in the list. */
const NAMED_KEYS = new Map<string, readonly string[]>([
  ["Backspace", ["Backspace", "Delete"]],
  ["Delete", ["Delete"]],
  ["Up", ["ArrowUp"]],
  ["Down", ["ArrowDown"]],
  ["Left", ["ArrowLeft"]],
  ["Right", ["ArrowRight"]],
  ["Space", [" "]],
  ["Home", ["Home"]],
  ["End", ["End"]],
  ["PageUp", ["PageUp"]],
  ["PageDown", ["PageDown"]],
  ["Plus", ["+"]],
  ...Array.from(
    { length: 12 },
    (_, index) => [`F${index + 1}`, [`F${index + 1}`]] as const
  ),
]);

/** Where punctuation sits on a US keyboard, for a press that ⇧ turned into another character (⇧/ is ?). */
const PUNCTUATION_CODES = new Map([
  [",", "Comma"],
  [".", "Period"],
  ["/", "Slash"],
  [";", "Semicolon"],
  ["'", "Quote"],
  ["[", "BracketLeft"],
  ["]", "BracketRight"],
  ["\\", "Backslash"],
  ["-", "Minus"],
  ["=", "Equal"],
  ["`", "Backquote"],
]);

const pressesKey = (press: MenuKeyPress, key: string, mac: boolean): boolean =>
  NAMED_KEYS.get(key)?.includes(press.key) ??
  (key.length === 1 &&
    (press.key.toLowerCase() === key.toLowerCase() ||
      (mac && press.code === `Key${key.toUpperCase()}`) ||
      (mac && press.code === `Digit${key}`) ||
      (press.shiftKey && press.code === PUNCTUATION_CODES.get(key))));

/** Whether a key press is an accelerator, such as "Alt+CommandOrControl+C", on this system. */
export const pressesAccelerator = (
  press: MenuKeyPress,
  accelerator: string,
  mac: boolean
): boolean => {
  const parts = accelerator.split("+");
  const key = parts.at(-1) ?? "";
  const command = mac ? press.metaKey : press.ctrlKey;
  const other = mac ? press.ctrlKey : press.metaKey;

  return (
    !other &&
    command === parts.includes("CommandOrControl") &&
    press.altKey === parts.includes("Alt") &&
    press.shiftKey === parts.includes("Shift") &&
    pressesKey(press, key, mac)
  );
};

/**
 * The choice a key press runs while an item's menu is open: the entry that
 * shows that key, for the item the menu belongs to, whichever entry is
 * highlighted. A held key acts once.
 */
export const menuChoiceForKey = (
  entries: readonly MenuEntry[],
  press: MenuKeyPress,
  mac: boolean
): MenuChoice | null => {
  if (press.repeat) {
    return null;
  }

  for (const entry of entries) {
    if (
      entry.kind === "choice" &&
      entry.enabled &&
      entry.accelerator !== undefined &&
      pressesAccelerator(press, entry.accelerator, mac)
    ) {
      return entry.choice;
    }
  }

  return null;
};

const MODIFIER_KEYS = new Set(["Alt", "Control", "Meta", "Shift", "AltGraph"]);

/**
 * An app shortcut, which an open menu keeps from the page under it unless
 * the menu shows it: any key held with ⌘ on a Mac, or Ctrl elsewhere.
 */
export const isAppChord = (press: MenuKeyPress, mac: boolean): boolean =>
  (mac ? press.metaKey : press.ctrlKey) && !MODIFIER_KEYS.has(press.key);
