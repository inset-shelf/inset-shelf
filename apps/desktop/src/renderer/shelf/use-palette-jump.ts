import { isArchived } from "@shared/shelf";
import type { ItemGroup, ItemId, ShelfItem } from "@shared/shelf";
import { useState } from "react";

/**
 * The item the palette went to stays shown. Its words can still be on their
 * way to main, so whether the search hides it is judged again as each view
 * comes, and a search that hides it clears. Another search, another item
 * selected, an edit, or the item leaving the shelf ends that.
 */
export const usePaletteJump = ({
  editingId,
  groups,
  items,
  query,
  selectedId,
  setQuery,
}: {
  readonly editingId: ItemId | null;
  readonly groups: readonly ItemGroup[];
  readonly items: readonly ShelfItem[];
  readonly query: string;
  readonly selectedId: ItemId | null;
  readonly setQuery: (query: string) => void;
}): ((id: ItemId) => void) => {
  const [jump, setJump] = useState<{
    readonly id: ItemId;
    readonly query: string;
  } | null>(null);

  if (jump !== null) {
    if (
      jump.query !== query ||
      jump.id !== selectedId ||
      editingId !== null ||
      !items.some((item) => item.id === jump.id && !isArchived(item))
    ) {
      setJump(null);
    } else if (
      !groups.some((group) => group.items.some(({ id }) => id === jump.id))
    ) {
      setQuery("");
      setJump(null);
    }
  }

  return (id) => {
    setJump({ id, query });
  };
};
