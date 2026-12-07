import { bindingText } from "@shared/keybindings";

import { isMac } from "@/shared/platform";

import { useShortcutsView } from "./use-shortcuts";

/**
 * The keys that hide the shelf, after Hide Shelf in its tooltip: the user's
 * Show or Hide Shelf keys while they work, and Esc where it hides the shelf
 * (the list with nothing picked; in details Esc goes back). Nothing when
 * neither applies.
 */
export const HideShelfKeys = ({ esc }: { readonly esc: boolean }) => {
  const view = useShortcutsView();

  // Keys another app holds don't reach the shelf, so they aren't offered.
  const toggle = view.unavailable.includes("toggleShelf")
    ? null
    : view.keys.toggleShelf;

  const keys = [
    ...(esc ? ["Esc"] : []),
    ...(toggle === null ? [] : [bindingText(toggle, isMac)]),
  ];

  return keys.length === 0 ? null : (
    <span className="opacity-70">{keys.join(" or ")}</span>
  );
};
