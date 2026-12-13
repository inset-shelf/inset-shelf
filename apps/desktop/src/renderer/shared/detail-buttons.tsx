import {
  AppWindowIcon,
  Attachment01Icon,
  Calendar03Icon,
  Camera01Icon,
  CheckListIcon,
  Link01Icon,
  PenTool01Icon,
  TextAlignLeftIcon,
  Unlink03Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import type { AddMenuShortcuts } from "@shared/contracts";
import { bindingText } from "@shared/keybindings";
import type { ReactNode } from "react";

import { InputGroupButton } from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { isMac } from "@/shared/platform";

/** An icon button's name, and its keys where it has them, on hover: as the shelf's icon buttons say theirs. */
export const IconTip = ({
  children,
  keys,
  label,
}: {
  readonly children: ReactNode;
  readonly keys?: string | null;
  readonly label: string;
}) => (
  // Its tip can't be pointed at: sliding along a row of these, the pointer's path to a wide tip would keep the last one open over the next button.
  <Tooltip disableHoverableContent>
    <TooltipTrigger asChild>{children}</TooltipTrigger>
    <TooltipContent>
      {label}
      {keys === undefined || keys === null ? null : (
        <Kbd>{bindingText(keys, isMac)}</Kbd>
      )}
    </TooltipContent>
  </Tooltip>
);

/** A quiet icon button, named on hover with its keys. */
const QuietButton = ({
  icon,
  keys,
  label,
  onClick,
}: {
  readonly icon: typeof Calendar03Icon;
  readonly keys?: string | null;
  readonly label: string;
  readonly onClick: () => void;
}) => (
  <IconTip keys={keys} label={label}>
    <InputGroupButton
      aria-label={label}
      onClick={() => {
        onClick();
      }}
      size="icon-xs"
      variant="quiet"
    >
      <HugeiconsIcon icon={icon} />
    </InputGroupButton>
  </IconTip>
);

export type DetailButtonField = "due" | "steps" | "description";

/**
 * What a capture can add, as quiet icon buttons, in the order the details show under the note:
 * Description, Next Steps and Due, then a window, files and a drawing. Quick Capture adds a
 * screenshot after them; ⌘V pastes a picture with no button of its own.
 */
export const DetailButtons = ({
  noteIsDescription = false,
  onAdd,
  onAttach,
  onDraw,
  onLink,
  onScreenshot,
  shortcuts,
}: {
  /** The note is saved as the description, beside a selection: Description has no button of its own. */
  readonly noteIsDescription?: boolean;
  readonly onAdd: (field: DetailButtonField) => void;
  readonly onAttach: () => void;
  readonly onDraw: () => void;
  readonly onLink: () => void;
  readonly onScreenshot?: () => void;
  readonly shortcuts: AddMenuShortcuts;
}) => (
  <>
    {noteIsDescription ? null : (
      <QuietButton
        icon={TextAlignLeftIcon}
        keys={shortcuts.description}
        label="Description"
        onClick={() => {
          onAdd("description");
        }}
      />
    )}
    <QuietButton
      icon={CheckListIcon}
      keys={shortcuts.steps}
      label="Next Steps"
      onClick={() => {
        onAdd("steps");
      }}
    />
    <QuietButton
      icon={Calendar03Icon}
      keys={shortcuts.due}
      label="Due Date"
      onClick={() => {
        onAdd("due");
      }}
    />
    <QuietButton
      icon={AppWindowIcon}
      keys={shortcuts.newWindowLink}
      label="Link Window…"
      onClick={onLink}
    />
    <QuietButton
      icon={Attachment01Icon}
      keys={shortcuts.attachFiles}
      label="Attach Files"
      onClick={onAttach}
    />
    <QuietButton
      icon={PenTool01Icon}
      keys={shortcuts.newDrawing}
      label="New Drawing"
      onClick={onDraw}
    />
    {onScreenshot === undefined ? null : (
      <QuietButton
        icon={Camera01Icon}
        keys={shortcuts.takeScreenshot}
        label="Take Screenshot"
        onClick={onScreenshot}
      />
    )}
  </>
);

/** Leaves a captured part out, or puts it back, from its own line: "Leave out source", "Put back source". */
export const LeaveOutToggle = ({
  kept,
  onToggle,
  what,
}: {
  readonly kept: boolean;
  readonly onToggle: () => void;
  /** "source", "selected text". */
  readonly what: string;
}) => {
  const label = kept ? `Leave out ${what}` : `Put back ${what}`;

  return (
    <IconTip label={label}>
      <Button
        aria-label={label}
        className="shrink-0"
        onClick={() => {
          onToggle();
        }}
        size="icon-xs"
        type="button"
        variant="quiet"
      >
        <HugeiconsIcon icon={kept ? Unlink03Icon : Link01Icon} />
      </Button>
    </IconTip>
  );
};
