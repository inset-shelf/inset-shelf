import { COLOR_HEX, tagHex } from "@shared/colors";
import { HexColorSchema } from "@shared/shelf";
import type { HexColor, ItemId, ShelfDoc, ShelfOp } from "@shared/shelf";

import { PopoverAnchor } from "@/components/ui/popover";
import { ColorPopover } from "@/shared/color-popover";

import type { MenuAnchor } from "./menus";

export interface ColorPick {
  readonly id: ItemId;
  readonly anchor: MenuAnchor;
  readonly initial: HexColor;
}

/** A pick for an item, where its menu was and lined up with its row; in details the row is hidden, so only where the menu was. */
export const colorPickFor = (
  doc: ShelfDoc,
  id: ItemId,
  menu: MenuAnchor | null
): ColorPick | null => {
  const item = doc.items.find((candidate) => candidate.id === id);

  if (item === undefined || menu === null) {
    return null;
  }

  const row = document
    .querySelector(`[data-item-id="${id}"]`)
    ?.getBoundingClientRect();

  return {
    anchor:
      row === undefined || row.width === 0
        ? menu
        : { ...menu, align: "start", width: row.width, x: row.x },
    id,
    initial: HexColorSchema.parse(tagHex(item) ?? COLOR_HEX.blue),
  };
};

/** The one operation a pick ends in; none when no colour was chosen or it is the item's own. */
export const colorPicked = (
  doc: ShelfDoc,
  pick: ColorPick,
  color: HexColor | null
): ShelfOp | null => {
  const item = doc.items.find((candidate) => candidate.id === pick.id);

  return color === null || item === undefined || color === tagHex(item)
    ? null
    : { color, id: pick.id, type: "setColor" };
};

interface PickerProps {
  /** The colour chosen, or null when the pick was cancelled or left untouched; called once. */
  readonly onClose: (pick: ColorPick, color: HexColor | null) => void;
  /** The popover has left the page. */
  readonly onClosed: () => void;
}

/** Any colour for an item, beside it. */
export const CustomColorPopover = ({
  onClose,
  onClosed,
  pick,
}: PickerProps & { readonly pick: ColorPick | null }) =>
  pick === null ? null : (
    <ColorPopover
      align={pick.anchor.align}
      initial={pick.initial}
      key={pick.id}
      onClose={(color) => {
        onClose(pick, color);
      }}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        onClosed();
      }}
      open
    >
      <PopoverAnchor asChild>
        <span
          aria-hidden="true"
          className="pointer-events-none fixed top-(--y) left-(--x) h-(--h) w-(--w)"
          style={{
            "--h": `${pick.anchor.height}px`,
            "--w": `${pick.anchor.width}px`,
            "--x": `${pick.anchor.x}px`,
            "--y": `${pick.anchor.y}px`,
          }}
        />
      </PopoverAnchor>
    </ColorPopover>
  );
