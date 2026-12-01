import { COLOR_HEX, tagHex } from "@shared/colors";
import { HexColorSchema } from "@shared/shelf";
import type { HexColor, ItemId, ShelfDoc, ShelfOp } from "@shared/shelf";
import { useRef, useState } from "react";

import { ColorPicker } from "@/components/ui/color-picker";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@/components/ui/popover";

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

/** The one operation a pick ends in; none when it was cancelled or kept the item's colour. */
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
  /** The colour chosen, or null when the pick was cancelled; called once. */
  readonly onClose: (pick: ColorPick, color: HexColor | null) => void;
  /** The popover has left the page. */
  readonly onClosed: () => void;
}

const Picker = ({
  onClose,
  onClosed,
  pick,
}: PickerProps & { readonly pick: ColorPick }) => {
  const [draft, setDraft] = useState(pick.initial);
  const closed = useRef(false);

  const close = (color: HexColor | null): void => {
    if (!closed.current) {
      closed.current = true;
      onClose(pick, color);
    }
  };

  return (
    <Popover
      onOpenChange={(open) => {
        if (!open) {
          close(draft);
        }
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
      <PopoverContent
        align={pick.anchor.align}
        aria-label="Custom Colour"
        className="w-60"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onClosed();
        }}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          close(null);
        }}
        // The shelf's own keys (archive, remove, check off) must not reach the item behind it.
        onKeyDown={(event) => {
          event.stopPropagation();

          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            close(draft);
          }
        }}
      >
        <ColorPicker
          onChange={(hex) => {
            const parsed = HexColorSchema.safeParse(hex);

            if (parsed.success) {
              setDraft(parsed.data);
            }
          }}
          value={draft}
        />
      </PopoverContent>
    </Popover>
  );
};

/**
 * Any colour for an item, beside it. Dragging only previews; the colour is
 * chosen once, by Return or by closing the popover, and Escape keeps the
 * item's colour as it was.
 */
export const CustomColorPopover = ({
  pick,
  ...props
}: PickerProps & { readonly pick: ColorPick | null }) =>
  pick === null ? null : <Picker key={pick.id} pick={pick} {...props} />;
