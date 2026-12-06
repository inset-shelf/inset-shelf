import { Cancel01Icon, PlusSignIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import type { CaptureLinkedWindow } from "@shared/contracts";
import { DESCRIPTION_MAX } from "@shared/shelf";
import { useState } from "react";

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
      {linked.thumbUrl === "" ? (
        <span className="bg-muted ring-foreground/10 block h-9 w-14 shrink-0 rounded ring-1" />
      ) : (
        <img
          alt=""
          className="bg-muted ring-foreground/10 block h-9 w-14 shrink-0 rounded object-cover object-top ring-1"
          draggable={false}
          src={linked.thumbUrl}
        />
      )}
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
      <Button
        aria-label={`Remove ${linked.name}`}
        className="shrink-0"
        onClick={onRemove}
        size="icon-xs"
        type="button"
        variant="ghost"
      >
        <HugeiconsIcon icon={Cancel01Icon} />
      </Button>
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
