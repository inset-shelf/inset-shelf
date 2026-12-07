import {
  AppWindowIcon,
  Attachment01Icon,
  Calendar03Icon,
  Camera01Icon,
  CheckListIcon,
  ImageAdd01Icon,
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
  <Tooltip>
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

/** ⌘V pastes a picture anywhere in Quick Capture; the button says so. */
const PASTE_KEYS = "CommandOrControl+V";

/**
 * What a capture can add, as quiet icon buttons: Due, Next Steps and Description, then a window,
 * files and a drawing. Quick Capture adds a screenshot and a pasted picture after them.
 */
export const DetailButtons = ({
  onAdd,
  onAttach,
  onDraw,
  onLink,
  onPaste,
  onScreenshot,
  shortcuts,
}: {
  readonly onAdd: (field: DetailButtonField) => void;
  readonly onAttach: () => void;
  readonly onDraw: () => void;
  readonly onLink: () => void;
  readonly onPaste?: () => void;
  readonly onScreenshot?: () => void;
  readonly shortcuts: AddMenuShortcuts;
}) => (
  <>
    <QuietButton
      icon={Calendar03Icon}
      keys={shortcuts.due}
      label="Due Date"
      onClick={() => {
        onAdd("due");
      }}
    />
    <QuietButton
      icon={CheckListIcon}
      keys={shortcuts.steps}
      label="Next Steps"
      onClick={() => {
        onAdd("steps");
      }}
    />
    <QuietButton
      icon={TextAlignLeftIcon}
      keys={shortcuts.description}
      label="Description"
      onClick={() => {
        onAdd("description");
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
    {onPaste === undefined ? null : (
      <QuietButton
        icon={ImageAdd01Icon}
        keys={PASTE_KEYS}
        label="Paste Image"
        onClick={onPaste}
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
