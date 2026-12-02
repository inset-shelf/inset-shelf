import { HexColorSchema } from "@shared/shelf";
import type { HexColor } from "@shared/shelf";
import { useEffect, useState } from "react";
import { z } from "zod";

/** A colour kept in the toolbar; the one with the lowest `used` was used longest ago. */
interface SavedInk {
  readonly color: HexColor;
  readonly used: number;
}

/** In the toolbar's order: the first kept first. */
export type SavedInks = readonly SavedInk[];

/** As many as still fit the toolbar of the smallest drawing window. */
export const SAVED_INKS_MAX = 3;

/**
 * A colour drawn with: kept in the toolbar, or marked as just used when it
 * is there already, where it stays. With the toolbar full, the colour used
 * longest ago makes room.
 */
export const keepInk = (saved: SavedInks, color: HexColor): SavedInks => {
  const used = Math.max(0, ...saved.map((ink) => ink.used)) + 1;

  if (saved.some((ink) => ink.color === color)) {
    return saved.map((ink) => (ink.color === color ? { color, used } : ink));
  }

  const [oldest] = saved.toSorted((a, b) => a.used - b.used);

  return [
    ...(saved.length < SAVED_INKS_MAX
      ? saved
      : saved.filter((ink) => ink !== oldest)),
    { color, used },
  ];
};

export const dropInk = (saved: SavedInks, color: HexColor): SavedInks =>
  saved.filter((ink) => ink.color !== color);

const StoredSchema = z.array(
  z.object({ color: HexColorSchema, used: z.number() })
);

/** The kept colours from storage; missing or damaged ones read as none, and more than fit as the last that do. */
export const readSavedInks = (raw: string | null): SavedInks => {
  try {
    const parsed = StoredSchema.safeParse(JSON.parse(raw ?? "[]"));

    return parsed.success
      ? parsed.data
          .filter(
            (ink, at, all) =>
              all.findIndex((other) => other.color === ink.color) === at
          )
          .slice(-SAVED_INKS_MAX)
      : [];
  } catch {
    return [];
  }
};

const SAVED_INKS_KEY = "inset-shelf.saved-inks";

const stored = (): SavedInks => {
  try {
    return readSavedInks(localStorage.getItem(SAVED_INKS_KEY));
  } catch {
    return [];
  }
};

/** The custom colours kept in the toolbar across drawings and launches. */
export const useSavedInks = () => {
  const [saved, setSaved] = useState(stored);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_INKS_KEY, JSON.stringify(saved));
    } catch {
      // Unsaved, they still last as long as the window.
    }
  }, [saved]);

  return {
    drop: (color: HexColor): void => {
      setSaved((current) => dropInk(current, color));
    },
    keep: (color: HexColor): void => {
      setSaved((current) => keepInk(current, color));
    },
    saved: saved.map((ink) => ink.color),
  };
};
