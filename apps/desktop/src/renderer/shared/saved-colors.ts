import { HexColorSchema } from "@shared/shelf";
import type { HexColor } from "@shared/shelf";
import { useSyncExternalStore } from "react";
import { z } from "zod";

/** The colours the user saved, in the order saved; the shelf's colour menu and the drawing toolbar both show them. */
export type SavedColors = readonly HexColor[];

/** As many as fit the drawing toolbar of the smallest drawing window. */
export const SAVED_COLORS_MAX = 3;

/** With a colour saved after the others; unchanged when it is saved already or there is no room. */
export const saveColor = (saved: SavedColors, color: HexColor): SavedColors =>
  saved.includes(color) || saved.length >= SAVED_COLORS_MAX
    ? saved
    : [...saved, color];

export const unsaveColor = (saved: SavedColors, color: HexColor): SavedColors =>
  saved.filter((each) => each !== color);

const StoredSchema = z.array(HexColorSchema);

/** The saved colours from storage; missing or damaged storage reads as none, and more than fit as the first that do. */
export const readSavedColors = (raw: string | null): SavedColors => {
  try {
    const parsed = StoredSchema.safeParse(JSON.parse(raw ?? "[]"));

    return parsed.success
      ? [...new Set(parsed.data)].slice(0, SAVED_COLORS_MAX)
      : [];
  } catch {
    return [];
  }
};

const KEY = "inset-shelf.saved-colors";

const listeners = new Set<() => void>();

const rawStored = (): string | null => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};

// One array per stored text, so the store hands React the same snapshot until it changes.
interface Snapshot {
  readonly raw: string | null;
  readonly colors: SavedColors;
}

let snapshot: Snapshot = { colors: [], raw: null };

const read = (): SavedColors => {
  const raw = rawStored();

  if (raw !== snapshot.raw) {
    snapshot = { colors: readSavedColors(raw), raw };
  }

  return snapshot.colors;
};

const write = (next: SavedColors): void => {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Unsaved, nothing changes; the controls stay as they were.
  }

  for (const listener of listeners) {
    listener();
  }
};

// The other windows hear of a change through `storage`; the window that wrote it, from `write`.
const subscribe = (listener: () => void): (() => void) => {
  const onStorage = (event: StorageEvent): void => {
    if (event.key === KEY || event.key === null) {
      listener();
    }
  };

  listeners.add(listener);
  window.addEventListener("storage", onStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
};

export interface SavedColorsStore {
  readonly saved: SavedColors;
  readonly save: (color: HexColor) => void;
  readonly unsave: (color: HexColor) => void;
}

/** The saved colours, kept across windows and launches. */
export const useSavedColors = (): SavedColorsStore => ({
  save: (color) => {
    write(saveColor(read(), color));
  },
  saved: useSyncExternalStore(subscribe, read),
  unsave: (color) => {
    write(unsaveColor(read(), color));
  },
});
