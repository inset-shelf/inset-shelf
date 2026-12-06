import { bindingText } from "@shared/keybindings";

import { isMac } from "@/shared/platform";

import { useShortcuts } from "./use-shortcuts";

/**
 * The keys that hide the shelf, after Hide Shelf in its tooltip: the user's
 * Show or Hide Shelf keys, and Esc where it hides the shelf (the list; in
 * details Esc goes back). Nothing when neither applies.
 */
export const HideShelfKeys = ({ esc }: { readonly esc: boolean }) => {
  const toggle = useShortcuts().toggleShelf;

  const keys = [
    ...(esc ? ["Esc"] : []),
    ...(toggle === null ? [] : [bindingText(toggle, isMac)]),
  ];

  return keys.length === 0 ? null : (
    <span className="opacity-70">{keys.join(" or ")}</span>
  );
};
