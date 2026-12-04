import {
  ArrowUpRight01Icon,
  CircleIcon,
  Copy01Icon,
  Cursor01Icon,
  Delete02Icon,
  Location01Icon,
  SlashIcon,
  PencilIcon,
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
import { useState } from "react";
import type { MouseEvent, ReactNode } from "react";

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { Kbd } from "@/components/ui/kbd";
import { PopoverTrigger } from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ANY_COLOR, ColorPopover, HAIRLINE } from "@/shared/color-popover";
import { useSavedColors } from "@/shared/saved-colors";
import type { SavedColors } from "@/shared/saved-colors";
import { coach } from "@/tutorial/anchors";

import { inkColor } from "./render";
import { COLORS, TOOLS } from "./sketch";
import type { Color, Ink, Stroke, Tool } from "./sketch";
import { REDO_KEYS, SAVE_KEYS, TOOL_KEYS, UNDO_KEYS } from "./use-drawing-keys";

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

export interface ToolbarProps {
  readonly tool: Tool;
  /** The ink and stroke shown: the selection's, or the next mark's; null when the selection mixes them. */
  readonly color: Ink | null;
  readonly stroke: Stroke | null;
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
  /** The custom colour picker or a saved colour's menu opens; the picker reports what it chose through `onColor`. */
  readonly onOverlayOpen: () => void;
  /** The picker or menu has closed, whether or not it chose anything. */
  readonly onOverlayClose: () => void;
  readonly onStroke: (stroke: Stroke) => void;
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
}: {
  readonly label: string;
  readonly keys?: string;
  readonly children: ReactNode;
}) => (
  <Tooltip>
    <TooltipTrigger asChild>{children}</TooltipTrigger>
    <TooltipContent side="top">
      {label}
      {keys === undefined ? null : <Kbd>{keys}</Kbd>}
    </TooltipContent>
  </Tooltip>
);

const Divider = () => (
  <div aria-hidden className="bg-border mx-1 h-5 w-px max-[720px]:mx-0.5" />
);

/** Inks and the stroke restyle what is selected or being typed, so a click on them leaves focus, and with it the selection, where it is. */
const keepFocus = (event: MouseEvent): void => {
  event.preventDefault();
};

/** Swatches sit closer than the other buttons, as one palette, so a full row of saved colours still fits the smallest window. */
const SWATCH_BUTTON = "w-6";

const SWATCH =
  "ring-offset-background group-aria-pressed/button:ring-foreground/40 size-4 rounded-full group-aria-pressed/button:ring-2 group-aria-pressed/button:ring-offset-1";

type OverlayProps = Pick<
  ToolbarProps,
  "locked" | "onOverlayOpen" | "onOverlayClose"
>;

/** A saved colour, kept in the toolbar; its right-click menu removes it from the saved colours. */
const SavedInk = ({
  color,
  locked,
  onColor,
  onDrop,
  onOverlayClose,
  onOverlayOpen,
  pressed,
}: OverlayProps & {
  readonly color: HexColor;
  readonly pressed: boolean;
  readonly onColor: (color: HexColor) => void;
  readonly onDrop: (color: HexColor) => void;
}) => {
  const label = `Saved Colour ${color.toUpperCase()}`;

  return (
    <ContextMenu
      onOpenChange={(open) => {
        if (open) {
          onOverlayOpen();
        } else {
          onOverlayClose();
        }
      }}
    >
      <Tip label={label}>
        <ContextMenuTrigger asChild disabled={locked}>
          <Button
            aria-label={label}
            className={SWATCH_BUTTON}
            data-swatch
            aria-pressed={pressed}
            disabled={locked}
            onClick={() => {
              onColor(color);
            }}
            onMouseDown={keepFocus}
            size="icon-sm"
            variant="ghost"
          >
            <span
              className={cn(SWATCH, HAIRLINE, "bg-(--swatch)")}
              style={{ "--swatch": color }}
            />
          </Button>
        </ContextMenuTrigger>
      </Tip>
      <ContextMenuContent>
        <ContextMenuItem
          onSelect={() => {
            onDrop(color);
          }}
        >
          Remove from Saved
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
};

/** The last swatch: any colour, from a picker above it, where colours are saved. It shows the colour when the ink is one that isn't saved. */
const CustomInk = ({
  color,
  dark,
  locked,
  onColor,
  onOverlayClose,
  onOverlayOpen,
  saved,
}: OverlayProps &
  Pick<ToolbarProps, "color" | "dark" | "onColor"> & {
    readonly saved: SavedColors;
  }) => {
  const [open, setOpen] = useState(false);

  const custom: HexColor | null =
    color !== null && isHexColor(color) && !saved.includes(color)
      ? color
      : null;

  return (
    <ColorPopover
      initial={HexColorSchema.parse(inkColor(color ?? "ink", dark))}
      modal
      onClose={(chosen) => {
        setOpen(false);
        onOverlayClose();

        if (chosen !== null) {
          onColor(chosen);
        }
      }}
      onOpen={() => {
        onOverlayOpen();
        setOpen(true);
      }}
      open={open}
      side="top"
    >
      <Tip label="Custom Colour">
        <PopoverTrigger asChild>
          <Button
            aria-label="Custom Colour"
            className={SWATCH_BUTTON}
            data-swatch
            aria-pressed={custom !== null}
            disabled={locked}
            onMouseDown={keepFocus}
            size="icon-sm"
            variant="ghost"
          >
            <span
              className={cn(
                SWATCH,
                custom === null
                  ? "bg-(image:--swatch)"
                  : cn(HAIRLINE, "bg-(--swatch)")
              )}
              style={{ "--swatch": custom ?? ANY_COLOR }}
            />
          </Button>
        </PopoverTrigger>
      </Tip>
    </ColorPopover>
  );
};

/** The floating pill under the page: tools, inks, stroke, history, and saving to the shelf. */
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
  onOverlayClose,
  onOverlayOpen,
  onRedo,
  onSave,
  onStroke,
  onTool,
  onUndo,
  stroke,
  tool,
}: ToolbarProps) => {
  const { saved, unsave } = useSavedColors();

  return (
    <div
      aria-label="Drawing tools"
      // In a window near its smallest (600 wide) the buttons draw smaller, so every tool still fits on one line.
      className="bg-background/70 border-foreground/10 flex items-center gap-0.5 rounded-xl border p-1 shadow-sm backdrop-blur-xl backdrop-saturate-150 max-[720px]:gap-0 max-[720px]:[&>[data-swatch]]:w-5.5 max-[720px]:[&>button]:size-6.5"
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
            className={SWATCH_BUTTON}
            data-swatch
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
      {saved.map((each) => (
        <SavedInk
          color={each}
          key={each}
          locked={locked}
          onColor={onColor}
          onDrop={unsave}
          onOverlayClose={onOverlayClose}
          onOverlayOpen={onOverlayOpen}
          pressed={each === color}
        />
      ))}
      <CustomInk
        color={color}
        dark={dark}
        locked={locked}
        onColor={onColor}
        onOverlayClose={onOverlayClose}
        onOverlayOpen={onOverlayOpen}
        saved={saved}
      />
      <Tip label="Thick stroke">
        <Button
          aria-label="Thick stroke"
          disabled={locked}
          aria-pressed={stroke === "thick"}
          onClick={() => {
            onStroke(stroke === "thick" ? "thin" : "thick");
          }}
          onMouseDown={keepFocus}
          size="icon-sm"
          variant="ghost"
        >
          <span className="bg-foreground h-0.5 w-4 rounded-full group-aria-pressed/button:h-1.5" />
        </Button>
      </Tip>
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
};
