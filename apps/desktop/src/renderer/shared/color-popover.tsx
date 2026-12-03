import {
  BookmarkAdd01Icon,
  BookmarkRemove01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import { COLOR_HEX } from "@shared/colors";
import { COLORS, HexColorSchema } from "@shared/shelf";
import type { HexColor } from "@shared/shelf";
import type { ComponentProps, KeyboardEvent, ReactNode } from "react";
import { useRef, useState } from "react";

import { ColorPicker } from "@/components/ui/color-picker";
import { Popover, PopoverContent } from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { SAVED_COLORS_MAX, useSavedColors } from "./saved-colors";

/** The swatch that opens the picker: every preset hue around a circle. */
export const ANY_COLOR = `conic-gradient(${[
  ...COLORS.filter((color) => color !== "gray"),
  "red" as const,
]
  .map((color) => COLOR_HEX[color])
  .join(", ")})`;

/** A custom colour has no theme to follow, so a hairline keeps one near the background's own colour visible. */
export const HAIRLINE = "inset-ring-foreground/15 inset-ring";

/** What the picker holds: nothing chosen yet, a colour, or hex text that isn't one. */
export type ColorDraft =
  | { readonly kind: "untouched" }
  | { readonly kind: "valid"; readonly hex: HexColor }
  | { readonly kind: "invalid"; readonly hex: HexColor };

export const UNTOUCHED: ColorDraft = { kind: "untouched" };

/** The colour a draft chooses: none while untouched or while the hex text isn't a colour. */
export const chosenColor = (draft: ColorDraft): HexColor | null =>
  draft.kind === "valid" ? draft.hex : null;

/**
 * Return in the picker chooses its colour, unless the hex text isn't one;
 * on a button (a saved colour, Save) it presses the button instead.
 */
export const choosesOnReturn = (event: KeyboardEvent): boolean =>
  event.key === "Enter" &&
  !event.nativeEvent.isComposing &&
  !(event.target instanceof HTMLButtonElement);

/**
 * The picker, with the saved colours beside its hex field. A saved colour
 * moves the picker to it; the bookmark saves the colour shown, or lets a
 * saved one go. Both hand the keyboard back to the hex field, so the next
 * Return chooses.
 */
export const ColorChooser = ({
  draft,
  initial,
  onDraft,
}: {
  readonly initial: HexColor;
  readonly draft: ColorDraft;
  readonly onDraft: (draft: ColorDraft) => void;
}) => {
  const { save, saved, unsave } = useSavedColors();
  const shown = draft.kind === "untouched" ? initial : draft.hex;
  const isSaved = saved.includes(shown);
  const full = !isSaved && saved.length >= SAVED_COLORS_MAX;
  const label = isSaved ? "Remove from Saved" : "Save Colour";
  const pane = useRef<HTMLDivElement>(null);

  const toField = (): void => {
    pane.current?.querySelector("input")?.focus();
  };

  return (
    <div className="flex min-h-0 flex-col gap-2.5" ref={pane}>
      <ColorPicker
        fieldEnd={
          <fieldset
            aria-label="Saved Colours"
            className="m-0 flex min-w-0 shrink-0 items-center border-0 p-0"
          >
            {saved.map((color) => (
              <Tooltip key={color}>
                <TooltipTrigger asChild>
                  <button
                    aria-label={`Saved Colour ${color.toUpperCase()}`}
                    aria-pressed={color === shown}
                    className="group/swatch focus-visible:ring-ring/50 flex size-6 items-center justify-center rounded-md outline-none focus-visible:ring-3"
                    onClick={() => {
                      onDraft({ hex: color, kind: "valid" });
                      toField();
                    }}
                    type="button"
                  >
                    <span
                      className={cn(
                        "ring-offset-popover group-aria-pressed/swatch:ring-foreground/40 size-4 rounded-full bg-(--swatch) group-aria-pressed/swatch:ring-2 group-aria-pressed/swatch:ring-offset-1",
                        HAIRLINE
                      )}
                      style={{ "--swatch": color }}
                    />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top">
                  Saved Colour {color.toUpperCase()}
                </TooltipContent>
              </Tooltip>
            ))}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  aria-label={label}
                  disabled={full || draft.kind === "invalid"}
                  onClick={() => {
                    if (isSaved) {
                      unsave(shown);
                    } else {
                      save(shown);
                    }

                    toField();
                  }}
                  size="icon-xs"
                  variant="ghost"
                >
                  <HugeiconsIcon
                    className="size-3.5"
                    icon={isSaved ? BookmarkRemove01Icon : BookmarkAdd01Icon}
                  />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top">{label}</TooltipContent>
            </Tooltip>
          </fieldset>
        }
        invalid={draft.kind === "invalid"}
        onChange={(hex) => {
          onDraft(
            hex === null
              ? { hex: shown, kind: "invalid" }
              : { hex: HexColorSchema.parse(hex), kind: "valid" }
          );
        }}
        value={shown}
      />
      {full ? (
        <p className="text-muted-foreground text-xs">
          Three colours are saved. Remove one to save another.
        </p>
      ) : null}
    </div>
  );
};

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
  const [draft, setDraft] = useState<ColorDraft>(UNTOUCHED);
  const reported = useRef(false);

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
          close(chosenColor(draft));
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

          if (choosesOnReturn(event)) {
            event.preventDefault();

            if (draft.kind !== "invalid") {
              close(chosenColor(draft));
            }
          }
        }}
      >
        <ColorChooser draft={draft} initial={initial} onDraft={setDraft} />
      </PopoverContent>
    </Popover>
  );
};
