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
  /** Windows' own count of clipboard changes. Nothing is decided on it. */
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
 * image copied in an app by nothing else: both bring the same formats. Every
 * snip changes the clipboard a second time under no owner, and that change
 * is none.
 */
export const isSnip = (change: ClipboardChange): boolean =>
  change.owner !== null && SNIPPING_TOOL.test(change.owner);

/** How far apart a snip can reach the clipboard and the Screenshots folder. */
export const SNIP_PAIR_MS = 3000;

/** A Windows screenshot as it was noticed: where, and when. */
export interface SnipSighting {
  readonly from: "clipboard" | "file";
  readonly at: number;
}

/**
 * What the card does for a sighting: `show` a new screenshot; or, for the
 * other half of the snip it shows already, `name` it after the file that
 * just came, or `keep` it as it is, named after its file.
 */
export type SnipCard = "show" | "name" | "keep";

export type SnipSeen<S extends SnipSighting> =
  | { readonly card: "show"; readonly waiting: S }
  /** `of` is the clipboard's half, which the card shows. */
  | { readonly card: "name"; readonly waiting: null; readonly of: S }
  | { readonly card: "keep"; readonly waiting: null };

/**
 * One card per snip. With Snipping Tool's "Automatically save screenshots"
 * on, a snip reaches the clipboard and the Screenshots folder, in either
 * order: a sighting from the other place, soon after one still `waiting` for
 * its other half, is the same snip. Each sighting pairs once.
 */
export const sightSnip = <S extends SnipSighting>(
  waiting: S | null,
  next: S
): SnipSeen<S> => {
  if (
    waiting === null ||
    waiting.from === next.from ||
    Math.abs(next.at - waiting.at) > SNIP_PAIR_MS
  ) {
    return { card: "show", waiting: next };
  }

  return next.from === "file"
    ? { card: "name", of: waiting, waiting: null }
    : { card: "keep", waiting: null };
};
