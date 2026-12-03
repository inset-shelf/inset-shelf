import {
  ArrowUpRight01Icon,
  CircleIcon,
  Copy01Icon,
  Cursor01Icon,
  Delete02Icon,
  Location01Icon,
  MinusSignIcon,
  SlashIcon,
  PencilIcon,
  PlusSignIcon,
  Redo02Icon,
  SquareIcon,
  TextIcon,
  Tick02Icon,
  Undo02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import { isHexColor } from "@shared/colors";
import { HexColorSchema } from "@shared/shelf";
import type { HexColor } from "@shared/shelf";
import { useRef, useState } from "react";
import type { MouseEvent, ReactNode } from "react";

import { Kbd } from "@/components/ui/kbd";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ANY_COLOR, ColorPopover } from "@/shared/color-popover";
import { coach } from "@/tutorial/anchors";

import { inkColor } from "./render";
import { COLORS, SIZES, TOOLS } from "./sketch";
import type { Color, Ink, Size, Tool } from "./sketch";
import {
  REDO_KEYS,
  RESET_ZOOM_KEYS,
  SAVE_KEYS,
  TOOL_KEYS,
  UNDO_KEYS,
  ZOOM_IN_KEYS,
  ZOOM_OUT_KEYS,
} from "./use-drawing-keys";

const TOOL_LABEL: Readonly<Record<Tool, string>> = {
  arrow: "Arrow",
  ellipse: "Ellipse",
  line: "Line",
  pen: "Pen",
  pin: "Pin",
  rect: "Rectangle",
  select: "Select",
  text: "Text",
};

const TOOL_ICON: Readonly<Record<Tool, typeof PencilIcon>> = {
  arrow: ArrowUpRight01Icon,
  ellipse: CircleIcon,
  line: SlashIcon,
  pen: PencilIcon,
  pin: Location01Icon,
  rect: SquareIcon,
  select: Cursor01Icon,
  text: TextIcon,
};

const COLOR_LABEL: Readonly<Record<Color, string>> = {
  blue: "Blue",
  green: "Green",
  ink: "Ink",
  orange: "Orange",
  red: "Red",
};

const SIZE_LABEL: Readonly<Record<Size, string>> = {
  l: "Large",
  m: "Medium",
  s: "Small",
  xl: "Extra Large",
};

/** What the size button shows, as in Excalidraw. */
const SIZE_LETTERS: Readonly<Record<Size, string>> = {
  l: "L",
  m: "M",
  s: "S",
  xl: "XL",
};

export interface ToolbarProps {
  readonly tool: Tool;
  /** The ink and size shown: the selection's, or the next mark's; null when the selection mixes them, or a size is in between. */
  readonly color: Ink | null;
  readonly size: Size | null;
  readonly dark: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly canClear: boolean;
  /** There is something to save, and no save is under way. */
  readonly canSave: boolean;
  /** Its save or a quit is under way: nothing can change the marks (Round 8). */
  readonly locked: boolean;
  readonly onTool: (tool: Tool) => void;
  readonly onColor: (color: Ink) => void;
  /** The custom colour picker opens; it reports what it chose through `onColor`. */
  readonly onPickColor: () => void;
  /** The custom colour picker has closed, whether or not it chose a colour. */
  readonly onPickedColor: () => void;
  readonly onSize: (size: Size) => void;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onClear: () => void;
  readonly onSave: () => void;
  readonly onCopyAndSave: () => void;
}

const Tip = ({
  children,
  keys,
  label,
  side = "top",
}: {
  readonly label: string;
  readonly keys?: string;
  readonly side?: "top" | "bottom";
  readonly children: ReactNode;
}) => (
  <Tooltip>
    <TooltipTrigger asChild>{children}</TooltipTrigger>
    <TooltipContent side={side}>
      {label}
      {keys === undefined ? null : <Kbd>{keys}</Kbd>}
    </TooltipContent>
  </Tooltip>
);

/** The glass pill the drawing's controls float in over the page. */
const PILL =
  "bg-background/70 border-foreground/10 flex items-center gap-0.5 rounded-xl border p-1 shadow-sm backdrop-blur-xl backdrop-saturate-150";

const Divider = () => (
  <div aria-hidden className="bg-border mx-1 h-5 w-px max-[720px]:mx-0.5" />
);

/** Inks and sizes restyle what is selected or being typed, so a click on them leaves focus, and with it the selection, where it is. */
const keepFocus = (event: MouseEvent): void => {
  event.preventDefault();
};

const SWATCH =
  "ring-offset-background group-aria-pressed/button:ring-foreground/40 size-4 rounded-full group-aria-pressed/button:ring-2 group-aria-pressed/button:ring-offset-1";

/** The last swatch: any colour, from a picker above it. It shows the colour when the ink is one. */
const CustomInk = ({
  color,
  dark,
  locked,
  onColor,
  onPickColor,
  onPickedColor,
}: Pick<
  ToolbarProps,
  "color" | "dark" | "locked" | "onColor" | "onPickColor" | "onPickedColor"
>) => {
  const [open, setOpen] = useState(false);

  const custom: HexColor | null =
    color !== null && isHexColor(color) ? color : null;

  return (
    <ColorPopover
      initial={HexColorSchema.parse(inkColor(color ?? "ink", dark))}
      modal
      onClose={(chosen) => {
        setOpen(false);
        onPickedColor();

        if (chosen !== null) {
          onColor(chosen);
        }
      }}
      onOpen={() => {
        onPickColor();
        setOpen(true);
      }}
      open={open}
      side="top"
    >
      <Tip label="Custom Colour">
        <PopoverTrigger asChild>
          <Button
            aria-label="Custom Colour"
            aria-pressed={custom !== null}
            disabled={locked}
            onMouseDown={keepFocus}
            size="icon-sm"
            variant="ghost"
          >
            <span
              className={cn(
                SWATCH,
                custom === null ? "bg-(image:--swatch)" : "bg-(--swatch)"
              )}
              style={{ "--swatch": custom ?? ANY_COLOR }}
            />
          </Button>
        </PopoverTrigger>
      </Tip>
    </ColorPopover>
  );
};

/** Where focus may go and keep the selection though it is outside the page and its toolbar. */
export const KEEPS_SELECTION = "[data-keeps-selection]";

/** The toolbar's pickers, the size and the custom colour: keys there, the menu bar's too, are the picker's own. */
export const PICKER = '[data-slot="popover-content"]';

/**
 * The size button: it shows the size, and opens the four sizes above it. A
 * click leaves focus where it was, so the words being typed or the selection
 * take the size picked; opened from the keyboard, focus moves to the size
 * shown and goes back to the button when it closes.
 */
const SizePicker = ({
  locked,
  onSize,
  size,
}: Pick<ToolbarProps, "locked" | "onSize" | "size">) => {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const current = useRef<HTMLButtonElement>(null);
  // Opened from the keyboard, so focus is in the picker and goes back to the button.
  const keyboard = useRef(false);

  // A save or quit locks the marks: the picker closes, as the button disables.
  if (locked && open) {
    setOpen(false);
  }

  // Focus goes back to the button before the sizes go, so it never drops out of the drawing on the way and lets go of the selection.
  const close = (): void => {
    if (keyboard.current) {
      trigger.current?.focus();
    }

    setOpen(false);
  };

  return (
    <Popover
      onOpenChange={(next) => {
        if (next) {
          setOpen(true);
        } else {
          close();
        }
      }}
      open={open}
    >
      <Tip label="Size">
        <PopoverTrigger asChild>
          <Button
            // No size when the selection mixes them, or one is in between.
            aria-label={size === null ? "Size" : `Size: ${SIZE_LABEL[size]}`}
            disabled={locked}
            onMouseDown={keepFocus}
            ref={trigger}
            size="icon-sm"
            variant="ghost"
          >
            <span className="text-xs">
              {size === null ? "–" : SIZE_LETTERS[size]}
            </span>
          </Button>
        </PopoverTrigger>
      </Tip>
      <PopoverContent
        aria-label="Size"
        className="gap-0.5 p-1"
        data-keeps-selection
        onCloseAutoFocus={(event) => {
          if (!keyboard.current) {
            event.preventDefault();
          }
        }}
        // Keys in the picker are its own, never the window's shortcuts.
        onKeyDown={(event) => {
          event.stopPropagation();
        }}
        onEscapeKeyDown={(event) => {
          // Only the picker closes: open words stay open.
          event.stopPropagation();
        }}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          keyboard.current = document.activeElement === trigger.current;

          if (keyboard.current) {
            current.current?.focus();
          }
        }}
        side="top"
        size="fit"
      >
        {SIZES.map((each) => (
          <Button
            aria-pressed={each === size}
            className="justify-start"
            // Disabled as the lock comes, though the sizes are still closing: Space let go on one then picks nothing.
            disabled={locked}
            key={each}
            onClick={() => {
              onSize(each);
              close();
            }}
            onMouseDown={keepFocus}
            ref={each === (size ?? "m") ? current : undefined}
            size="sm"
            variant={each === size ? "secondary" : "ghost"}
          >
            {SIZE_LABEL[each]}
          </Button>
        ))}
      </PopoverContent>
    </Popover>
  );
};

/** The floating pill under the page: tools, inks, size, history, and saving to the shelf. */
export const Toolbar = ({
  canClear,
  canRedo,
  canSave,
  canUndo,
  color,
  dark,
  locked,
  onClear,
  onColor,
  onCopyAndSave,
  onPickColor,
  onPickedColor,
  onRedo,
  onSave,
  onSize,
  onTool,
  onUndo,
  size,
  tool,
}: ToolbarProps) => (
  <div
    aria-label="Drawing tools"
    // In a window near its smallest (600 wide) the buttons draw smaller, so every tool still fits on one line.
    className={cn(PILL, "max-[720px]:gap-0 max-[720px]:[&>button]:size-6.5")}
    role="toolbar"
  >
    {TOOLS.map((each) => (
      <Tip key={each} keys={TOOL_KEYS[each]} label={TOOL_LABEL[each]}>
        <Button
          aria-label={TOOL_LABEL[each]}
          {...(each === "pin" ? coach("pin-tool") : {})}
          disabled={locked}
          aria-pressed={each === tool}
          onClick={() => {
            onTool(each);
          }}
          size="icon-sm"
          variant={each === tool ? "secondary" : "ghost"}
        >
          <HugeiconsIcon icon={TOOL_ICON[each]} />
        </Button>
      </Tip>
    ))}
    <Divider />
    {COLORS.map((each) => (
      <Tip key={each} label={COLOR_LABEL[each]}>
        <Button
          aria-label={COLOR_LABEL[each]}
          disabled={locked}
          aria-pressed={each === color}
          onClick={() => {
            onColor(each);
          }}
          onMouseDown={keepFocus}
          size="icon-sm"
          variant="ghost"
        >
          <span
            className={cn(SWATCH, "bg-(--swatch)")}
            style={{ "--swatch": inkColor(each, dark) }}
          />
        </Button>
      </Tip>
    ))}
    <CustomInk
      color={color}
      dark={dark}
      locked={locked}
      onColor={onColor}
      onPickColor={onPickColor}
      onPickedColor={onPickedColor}
    />
    <SizePicker locked={locked} onSize={onSize} size={size} />
    <Divider />
    <Tip keys={UNDO_KEYS} label="Undo">
      <Button
        aria-label="Undo"
        disabled={locked || !canUndo}
        onClick={onUndo}
        size="icon-sm"
        variant="ghost"
      >
        <HugeiconsIcon icon={Undo02Icon} />
      </Button>
    </Tip>
    <Tip keys={REDO_KEYS} label="Redo">
      <Button
        aria-label="Redo"
        disabled={locked || !canRedo}
        onClick={onRedo}
        size="icon-sm"
        variant="ghost"
      >
        <HugeiconsIcon icon={Redo02Icon} />
      </Button>
    </Tip>
    <Tip label="Clear">
      <Button
        aria-label="Clear"
        disabled={locked || !canClear}
        onClick={onClear}
        size="icon-sm"
        variant="ghost"
      >
        <HugeiconsIcon icon={Delete02Icon} />
      </Button>
    </Tip>
    <Divider />
    <Tip label="Copy and Save">
      <Button
        aria-label="Copy and Save"
        disabled={locked || !canSave}
        onClick={onCopyAndSave}
        size="icon-sm"
        variant="ghost"
      >
        <HugeiconsIcon icon={Copy01Icon} />
      </Button>
    </Tip>
    <Tip keys={SAVE_KEYS} label="Save">
      <Button
        aria-label="Save"
        disabled={locked || !canSave}
        onClick={onSave}
        size="icon-sm"
      >
        <HugeiconsIcon icon={Tick02Icon} />
      </Button>
    </Tip>
  </div>
);

export interface ZoomControlProps {
  /** How large the drawing shows, as a percentage of its own size. */
  readonly percent: number;
  readonly onZoomIn: () => void;
  readonly onZoomOut: () => void;
  readonly onReset: () => void;
  /** Where its tips show: below it at the top of the page, so they never cover the window's header. */
  readonly tipSide: "top" | "bottom";
}

/** Excalidraw's zoom buttons, in the page's corner: out, the size (a click resets it), in. */
export const ZoomControl = ({
  onReset,
  onZoomIn,
  onZoomOut,
  percent,
  tipSide,
}: ZoomControlProps) => (
  <div aria-label="Zoom" className={PILL} role="toolbar">
    <Tip keys={ZOOM_OUT_KEYS} label="Zoom Out" side={tipSide}>
      <Button
        aria-label="Zoom Out"
        onClick={onZoomOut}
        onMouseDown={keepFocus}
        size="icon-sm"
        variant="ghost"
      >
        <HugeiconsIcon icon={MinusSignIcon} />
      </Button>
    </Tip>
    <Tip keys={RESET_ZOOM_KEYS} label="Reset Zoom" side={tipSide}>
      <Button
        aria-label={`Zoom ${percent}%, reset`}
        data-zoom={percent}
        onClick={onReset}
        onMouseDown={keepFocus}
        size="sm"
        variant="ghost"
      >
        {/* Wide enough for 3000%, so the buttons beside it stay put as it zooms. */}
        <span className="min-w-10 tabular-nums">{percent}%</span>
      </Button>
    </Tip>
    <Tip keys={ZOOM_IN_KEYS} label="Zoom In" side={tipSide}>
      <Button
        aria-label="Zoom In"
        onClick={onZoomIn}
        onMouseDown={keepFocus}
        size="icon-sm"
        variant="ghost"
      >
        <HugeiconsIcon icon={PlusSignIcon} />
      </Button>
    </Tip>
  </div>
);
