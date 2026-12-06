import {
  AppWindowIcon,
  PlusSignIcon,
  Unlink03Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import type { CaptureLinkedWindow } from "@shared/contracts";
import { DESCRIPTION_MAX } from "@shared/shelf";
import { useState } from "react";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Field } from "@/shared/labelled-field";
import { ThumbBox } from "@/shelf/item-meta";

const LinkedWindowRow = ({
  linked,
  onDescription,
  onRemove,
}: {
  readonly linked: CaptureLinkedWindow;
  readonly onDescription: (description: string) => void;
  readonly onRemove: () => void;
}) => {
  const [describing, setDescribing] = useState(linked.description !== "");

  return (
    <li className="flex min-w-0 items-center gap-2">
      {/* The picture details show for a linked window, or its app's initial without one. */}
      <ThumbBox
        app={linked.app}
        className="h-9 w-14"
        src={linked.thumbUrl === "" ? null : linked.thumbUrl}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs leading-tight font-medium">
          {linked.name}
        </p>
        {describing ? (
          <input
            aria-label={`Description of ${linked.name}`}
            autoFocus={linked.description === ""}
            className="placeholder:text-muted-foreground w-full bg-transparent text-xs outline-none"
            maxLength={DESCRIPTION_MAX}
            onChange={(event) => {
              onDescription(event.target.value);
            }}
            placeholder="What it’s for…"
            value={linked.description}
          />
        ) : (
          <button
            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-0.5 text-xs"
            onClick={() => {
              setDescribing(true);
            }}
            type="button"
          >
            <HugeiconsIcon className="size-3" icon={PlusSignIcon} />
            Description
          </button>
        )}
      </div>
      {/* Details' glyph for taking a window off an item; ✕ in Quick Capture means only Close. */}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            aria-label={`Remove ${linked.name}`}
            className="shrink-0"
            onClick={onRemove}
            size="icon-xs"
            type="button"
            variant="ghost"
          >
            <HugeiconsIcon icon={Unlink03Icon} />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Remove window</TooltipContent>
      </Tooltip>
    </li>
  );
};

/** The windows linked to the note with Link Window…, saved with it as Details' Link Window… does. */
export const LinkedWindows = ({
  onDescription,
  onRemove,
  windows,
}: {
  readonly windows: readonly CaptureLinkedWindow[];
  readonly onDescription: (id: string, description: string) => void;
  readonly onRemove: (id: string) => void;
}) =>
  windows.length === 0 ? null : (
    <Field icon={AppWindowIcon} label="Linked windows">
      <ul
        aria-label={
          windows.length === 1
            ? "1 window to link to the note"
            : `${windows.length} windows to link to the note`
        }
        className="flex max-h-40 flex-col gap-1.5 overflow-y-auto"
      >
        {windows.map((linked) => (
          <LinkedWindowRow
            key={linked.id}
            linked={linked}
            onDescription={(description) => {
              onDescription(linked.id, description);
            }}
            onRemove={() => {
              onRemove(linked.id);
            }}
          />
        ))}
      </ul>
    </Field>
  );

/**
 * The windows linked to the note: main adds them as the picker links them;
 * the page keeps which were removed and the description typed for each.
 */
export const useLinkedWindows = (
  linked: readonly CaptureLinkedWindow[] | undefined
) => {
  const [removed, setRemoved] = useState<ReadonlySet<string>>(() => new Set());

  const [notes, setNotes] = useState<Readonly<Record<string, string>>>({});

  const windows = (linked ?? [])
    .filter((each) => !removed.has(each.id))
    .map((each) => ({
      ...each,
      description: notes[each.id] ?? each.description,
    }));

  return {
    describe: (id: string, description: string): void => {
      setNotes((current) => ({ ...current, [id]: description }));
    },
    /** What Save and the draft send: each window kept, by id, with its description. */
    kept: windows.map(({ description, id }) => ({ description, id })),
    remove: (id: string): void => {
      setRemoved((current) => new Set([...current, id]));
    },
    windows,
  };
};
