import type { CaptureLinkedWindow } from "@shared/contracts";
import { useState } from "react";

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
