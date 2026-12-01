import { bindingText, tapOf } from "@shared/keybindings";

import { updateMenuItem } from "./update-state";
import type { UpdateAction, UpdateState } from "./update-state";

export type TrayAction =
  | "toggleShelf"
  | "openArchive"
  | "setUpPermissions"
  | "gettingStarted"
  | "showMeAround"
  | "whatsNew"
  | "changelog"
  | "openSettings"
  | "showShortcuts"
  | UpdateAction;

export type TrayItem =
  | { readonly kind: "separator" }
  | { readonly kind: "role"; readonly role: "about" | "quit" }
  | { readonly kind: "label"; readonly label: string }
  | {
      readonly kind: "item";
      readonly label: string;
      readonly action: TrayAction;
      /** Shown next to the label; the global shortcut is registered elsewhere. */
      readonly accelerator?: string;
    };

export interface TrayModel {
  readonly shelfVisible: boolean;
  /** macOS: Set Up Permissions… opens the onboarding at Allow access. */
  readonly setUpPermissions: boolean;
  /**
   * The keys shown beside Show Inset Shelf, Settings and Keyboard Shortcuts:
   * the user's own, null where there are none (or the global one could not
   * be registered).
   */
  readonly keys: {
    readonly toggleShelf: string | null;
    readonly openArchive?: string | null;
    readonly settings: string | null;
    readonly shortcuts: string | null;
  };
  readonly version: string;
  readonly update: UpdateState;
}

const SEPARATOR: TrayItem = { kind: "separator" };

const updateItem = (update: UpdateState): TrayItem => {
  const { action, label } = updateMenuItem(update);

  return action === null
    ? { kind: "label", label }
    : { action, kind: "item", label };
};

/** A double tap has no accelerator a menu can show; the tooltip names it instead. */
const accelerator = (value: string | null): { accelerator?: string } =>
  value === null || tapOf(value) !== null ? {} : { accelerator: value };

/** A plain macOS menu-bar menu: the app's actions, the version and its update, then About and Quit. */
export const trayMenu = (model: TrayModel): readonly TrayItem[] => [
  {
    action: "toggleShelf",
    kind: "item",
    label: model.shelfVisible ? "Hide Inset Shelf" : "Show Inset Shelf",
    ...accelerator(model.keys.toggleShelf),
  },
  {
    action: "openArchive",
    kind: "item",
    label: "Archive",
    ...accelerator(model.keys.openArchive ?? null),
  },
  SEPARATOR,
  {
    action: "openSettings",
    kind: "item",
    label: "Settings…",
    ...accelerator(model.keys.settings),
  },
  ...(model.setUpPermissions
    ? [
        {
          action: "setUpPermissions",
          kind: "item",
          label: "Set Up Permissions…",
        } as const,
      ]
    : []),
  {
    action: "showShortcuts",
    kind: "item",
    label: "Keyboard Shortcuts",
    ...accelerator(model.keys.shortcuts),
  },
  // The tutorial, also here: without a Dock icon the app has no Help menu.
  { action: "gettingStarted", kind: "item", label: "Getting Started" },
  { action: "showMeAround", kind: "item", label: "Show Me Around" },
  { action: "whatsNew", kind: "item", label: "What’s New" },
  { action: "changelog", kind: "item", label: "Changelog" },
  SEPARATOR,
  { kind: "label", label: `Version ${model.version}` },
  updateItem(model.update),
  SEPARATOR,
  { kind: "role", role: "about" },
  { kind: "role", role: "quit" },
];

/** "Inset Shelf (⌃⌥S)", or just the name when showing the shelf has no shortcut. */
export const trayTooltip = (isMac: boolean, toggle: string | null): string =>
  toggle === null
    ? "Inset Shelf"
    : `Inset Shelf (${bindingText(toggle, isMac)})`;
