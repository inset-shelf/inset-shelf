import { isArchived } from "@shared/shelf";
import type { ItemGroup, ItemId, ShelfItem } from "@shared/shelf";
import { useState } from "react";

/**
 * The item the palette went to stays shown: a search that hides it clears,
 * judged as the list comes back. Chosen over its own edit, its words can
 * still be on their way to main, so the judging goes on until the item
 * changes. Another search, another item selected, an edit, or the item
 * leaving the shelf ends that.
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
    /** The item as it was when the choice ended its edit; null when none was open. */
    readonly edited: ShelfItem | null;
  } | null>(null);

  if (jump !== null) {
    const item = items.find(({ id }) => id === jump.id);

    if (
      jump.query !== query ||
      jump.id !== selectedId ||
      editingId !== null ||
      item === undefined ||
      isArchived(item)
    ) {
      setJump(null);
    } else if (
      !groups.some((group) => group.items.some(({ id }) => id === jump.id))
    ) {
      setQuery("");
      setJump(null);
    } else if (item !== jump.edited) {
      setJump(null);
    }
  }

  return (id) => {
    setJump({
      edited:
        editingId === id
          ? (items.find((item) => item.id === id) ?? null)
          : null,
      id,
      query,
    });
  };
};
