import { createHash } from "node:crypto";

import { z } from "zod";

/** A screenshot copied to the clipboard holds a PNG and nothing else; an image copied from an app brings more. */
const SCREENSHOT_TYPES = new Set(["public.png", "public.tiff"]);

export const isScreenshotClipboard = (types: readonly string[]): boolean =>
  types.includes("public.png") &&
  types.every((type) => SCREENSHOT_TYPES.has(type));

/** One line from the Windows clipboard helper: a change of the clipboard, and the program that owned it then. */
const ClipboardChangeSchema = z.object({
  /** The program's full path; null when Windows names no owner. */
  owner: z.string().nullable(),
  /** Windows' own count of clipboard changes: which of two changes came later (`followSnips`). */
  seq: z.number(),
});

export type ClipboardChange = z.infer<typeof ClipboardChangeSchema>;

export const parseClipboardChange = (line: string): ClipboardChange | null => {
  try {
    const parsed = ClipboardChangeSchema.safeParse(JSON.parse(line));

    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
};

/**
 * Snipping Tool's program in its Store package, named by the package's
 * family (Microsoft.ScreenSketch_8wekyb3d8bbwe): the folder carries a version
 * and a build between the two halves, and the program's name is in no
 * language.
 */
const SNIPPING_TOOL =
  /[\\/]Microsoft\.ScreenSketch_[^\\/]*_8wekyb3d8bbwe[\\/](?:[^\\/]+[\\/])*SnippingTool\.exe$/iu;

/**
 * Snipping Tool made the change: a new snip (Win+Shift+S, or the Print
 * Screen key where it opens Snipping Tool). Windows tells a snip from an
 * image copied in an app by nothing else: both bring the same formats. One
 * snip changes the clipboard more than once: a second time under no owner,
 * which is none, or under Snipping Tool again, which `sightSnip` joins.
 */
export const isSnip = (change: ClipboardChange): boolean =>
  change.owner !== null && SNIPPING_TOOL.test(change.owner);

/**
 * Takes each snip's image off the clipboard, from the Windows helper's lines.
 * The helper names a change's owner when Windows reports the change; `read`
 * gives the image the clipboard holds later, when the line is handled, and
 * says nothing of which change that image is. So the image is the snip's
 * only when no other named program's later change is known once `settle`
 * has waited for its line. The snip's own later changes, under Snipping Tool
 * or no owner, hold its picture still.
 *
 * Three orders no line tells apart. Another program's line that comes later
 * than `settle` waits: its image is taken for the snip. Another program's
 * copy after the read, within `settle`: the snip is left. And a copy Windows
 * names no owner for reads as the snip's own second change.
 */
export const followSnips = <I>(
  read: () => Promise<I | null>,
  settle: () => Promise<void>
): ((line: string) => Promise<I | null>) => {
  // Windows' count at the newest change of a named program that is not Snipping Tool.
  let others = -1;

  const take = async (line: string): Promise<I | null> => {
    const change = parseClipboardChange(line);

    if (change === null) {
      return null;
    }

    if (!isSnip(change)) {
      if (change.owner !== null) {
        others = Math.max(others, change.seq);
      }

      return null;
    }

    const image = await read();

    if (image === null) {
      return null;
    }

    await settle();

    return others > change.seq ? null : image;
  };

  return take;
};

/** How far apart one snip's sightings can come, on the clipboard and in the Screenshots folder. */
export const SNIP_PAIR_MS = 3000;

/**
 * Names a snip's picture by its size in pixels, which a snip's clipboard
 * image and its file share. Their pixels are not compared: nothing measured
 * says the two decode alike, and a mismatch would show a second card.
 */
export const snipPicture = ({
  height,
  width,
}: {
  readonly height: number;
  readonly width: number;
}): string => `${width}x${height}`;

/**
 * Names a clipboard image by its pixels. Two snips of the same size, as two
 * of the full screen are, differ by them alone; one snip's two changes of
 * the clipboard are read the same way, and hold the same ones.
 */
export const snipPixels = (bitmap: Uint8Array): string =>
  createHash("sha256").update(bitmap).digest("base64");

/**
 * A Windows screenshot as it was noticed: where, when, and which picture
 * (`snipPicture`), with its pixels (`snipPixels`) when the clipboard held it.
 */
export type SnipSighting =
  | {
      readonly from: "clipboard";
      readonly at: number;
      readonly picture: string;
      readonly pixels: string;
    }
  | {
      readonly from: "file";
      readonly at: number;
      readonly picture: string;
    };

/** A snip whose card was shown, by the sighting that showed it. */
export interface SnipShown<S extends SnipSighting> {
  readonly shown: S;
  /** Its file has come. A snip has one, so a second file is another screenshot. */
  readonly saved: boolean;
}

/**
 * What the card does for a sighting: `show` a new screenshot; or, for one
 * more sighting of a snip it shows already, `name` it after the file that
 * just came (`of` is the sighting that showed it), or `keep` it as it is.
 */
export type SnipSeen<S extends SnipSighting> =
  | { readonly card: "show"; readonly recent: readonly SnipShown<S>[] }
  | {
      readonly card: "name";
      readonly recent: readonly SnipShown<S>[];
      readonly of: S;
    }
  | { readonly card: "keep"; readonly recent: readonly SnipShown<S>[] };

/**
 * `next` is one more sighting of a snip shown already: the same size, soon
 * before or after. A file is the snip's until its file has come. A clipboard
 * image is the snip's when the snip is known by its file alone, or when the
 * pixels are those of the clipboard image that showed it.
 */
const isSameSnip = <S extends SnipSighting>(
  { saved, shown }: SnipShown<S>,
  next: S
): boolean => {
  if (
    shown.picture !== next.picture ||
    Math.abs(next.at - shown.at) > SNIP_PAIR_MS
  ) {
    return false;
  }

  if (next.from === "file") {
    return !saved;
  }

  return shown.from === "file" || shown.pixels === next.pixels;
};

/**
 * One card per snip. A snip changes the clipboard once or twice under
 * Snipping Tool and, with its "Automatically save screenshots" on, makes one
 * file, in any order: a sighting of the same picture soon after a snip's
 * card was shown is that snip again. `recent` holds the snips shown lately;
 * of two that a sighting could be, it is the one noticed nearest in time.
 */
export const sightSnip = <S extends SnipSighting>(
  recent: readonly SnipShown<S>[],
  next: S
): SnipSeen<S> => {
  // A file is read until it decodes, so its sighting can come after newer ones: it forgets none of them.
  const live = recent.filter((snip) => next.at - snip.shown.at <= SNIP_PAIR_MS);

  const [same] = live
    .filter((snip) => isSameSnip(snip, next))
    .toSorted(
      (one, other) =>
        Math.abs(next.at - one.shown.at) - Math.abs(next.at - other.shown.at)
    );

  if (same === undefined) {
    return {
      card: "show",
      recent: [...live, { saved: next.from === "file", shown: next }],
    };
  }

  if (next.from === "clipboard") {
    return { card: "keep", recent: live };
  }

  return {
    card: "name",
    of: same.shown,
    recent: live.map((snip) =>
      snip === same ? { ...snip, saved: true } : snip
    ),
  };
};
