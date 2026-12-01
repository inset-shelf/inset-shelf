import { COLOR_HEX } from "@shared/colors";
import { COLORS, HexColorSchema } from "@shared/shelf";
import type { HexColor } from "@shared/shelf";
import type { ComponentProps, ReactNode } from "react";
import { useRef, useState } from "react";

import { ColorPicker } from "@/components/ui/color-picker";
import { Popover, PopoverContent } from "@/components/ui/popover";

/** The swatch that opens the picker: every preset hue around a circle. */
export const ANY_COLOR = `conic-gradient(${[
  ...COLORS.filter((color) => color !== "gray"),
  "red" as const,
]
  .map((color) => COLOR_HEX[color])
  .join(", ")})`;

/** What the picker holds: nothing chosen yet, a colour, or hex text that isn't one. */
type Draft =
  | { readonly kind: "untouched" }
  | { readonly kind: "valid"; readonly hex: HexColor }
  | { readonly kind: "invalid"; readonly hex: HexColor };

const UNTOUCHED: Draft = { kind: "untouched" };

const chosen = (draft: Draft): HexColor | null =>
  draft.kind === "valid" ? draft.hex : null;

interface ColorPopoverProps extends Pick<
  ComponentProps<typeof PopoverContent>,
  "align" | "side" | "onCloseAutoFocus"
> {
  /** Clicks away only close it, and reach nothing behind it. */
  readonly modal?: boolean;
  readonly open: boolean;
  /** Where it starts; only a colour the user moves to is ever chosen. */
  readonly initial: HexColor;
  /** The anchor or trigger it opens from. */
  readonly children: ReactNode;
  readonly onOpen?: () => void;
  /** Once per opening: the colour chosen, or null when it was cancelled, left untouched, or closed on hex text that isn't a colour. */
  readonly onClose: (color: HexColor | null) => void;
}

/**
 * Any colour, as a popover. Dragging and typing only preview; the colour is
 * chosen by Return or by closing the popover, and Escape cancels. Return
 * does nothing while the hex field holds something that isn't a colour.
 */
export const ColorPopover = ({
  children,
  initial,
  modal = false,
  onClose,
  onOpen,
  open,
  ...content
}: ColorPopoverProps) => {
  const [draft, setDraft] = useState<Draft>(UNTOUCHED);
  const reported = useRef(false);
  const shown = draft.kind === "untouched" ? initial : draft.hex;

  const close = (color: HexColor | null): void => {
    if (!reported.current) {
      reported.current = true;
      onClose(color);
    }
  };

  return (
    <Popover
      modal={modal}
      onOpenChange={(next) => {
        if (next) {
          reported.current = false;
          setDraft(UNTOUCHED);
          onOpen?.();
        } else {
          close(chosen(draft));
        }
      }}
      open={open}
    >
      {children}
      <PopoverContent
        {...content}
        aria-label="Custom Colour"
        className="max-h-(--radix-popover-content-available-height) w-60 overflow-y-auto"
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          close(null);
        }}
        // Keys in the picker are its own, never the window's shortcuts.
        onKeyDown={(event) => {
          event.stopPropagation();

          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();

            if (draft.kind !== "invalid") {
              close(chosen(draft));
            }
          }
        }}
      >
        <ColorPicker
          onChange={(hex) => {
            setDraft(
              hex === null
                ? { hex: shown, kind: "invalid" }
                : { hex: HexColorSchema.parse(hex), kind: "valid" }
            );
          }}
          value={shown}
        />
      </PopoverContent>
    </Popover>
  );
};
