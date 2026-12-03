import { createHash } from "node:crypto";

import { z } from "zod";

import { itemsConcealed, rawFormat } from "./clipboard-privacy";
import type { ClipboardSequence, MarkedItem } from "./clipboard-privacy";

/** A screenshot copied to the clipboard holds a PNG and nothing else; an image copied from an app brings more. */
const SCREENSHOT_TYPES = new Set(["public.png", "public.tiff"]);

export const isScreenshotClipboard = (types: readonly string[]): boolean =>
  types.includes("public.png") &&
  types.every((type) => SCREENSHOT_TYPES.has(type));

/**
 * The PNG of the screenshot the clipboard watcher saw at change count `expected`, or null. Electron lists the
 * formats at once but fetches the PNG from the clipboard as it is when asked for, so a password manager's
 * copy made in between could be read under the screenshot's list. The change counter must be `expected`
 * before the list and still `expected` after the PNG: the classification, the private-mark check and the
 * image are then one and the same copy. A counter that moved or can't be read drops the image.
 */
const readPng = async (
  expected: number,
  read: () => Promise<readonly MarkedItem[]>,
  sequence: ClipboardSequence,
  /** Whether a format may come with the picture; a copy with any other is dropped. */
  allowed: (type: string) => boolean
): Promise<Blob | null> => {
  const at = async (): Promise<number | null> =>
    await sequence().catch(() => null);

  if ((await at()) !== expected) {
    return null;
  }

  const items = await read();

  if (await itemsConcealed(items)) {
    return null;
  }

  const item = items.find((candidate) => candidate.types.includes("image/png"));

  if (!items.every((candidate) => candidate.types.every(allowed))) {
    return null;
  }

  if (item === undefined) {
    return null;
  }

  const png = await item.getType("image/png");

  return png instanceof Blob && (await at()) === expected ? png : null;
};

const isPng = (type: string): boolean => type === "image/png";

export const readScreenshotPng = async (
  expected: number,
  read: () => Promise<readonly MarkedItem[]>,
  sequence: ClipboardSequence,
  /** Only a copy that holds the picture and nothing else: an image copied from an app brings more (HTML, text). */
  pictureOnly = false
): Promise<Blob | null> =>
  await readPng(expected, read, sequence, pictureOnly ? isPng : () => true);

/**
 * What Windows adds to every Snipping Tool picture: the OLE data object's
 * own two formats, and the two marks that say whether clipboard history and
 * the cloud clipboard may take it. Named bare and as Electron names a format
 * it has no mime type for.
 */
const SNIP_EXTRAS = new Set(
  [
    "DataObject",
    "Ole Private Data",
    "CanIncludeInClipboardHistory",
    "CanUploadToCloudClipboard",
  ].flatMap((format) => [format.toLowerCase(), rawFormat(format).toLowerCase()])
);

/**
 * A Snipping Tool picture on the Windows clipboard, read as
 * `readScreenshotPng` reads a screenshot: the PNG, beside nothing but what
 * Windows adds to every snip. The private-mark check comes first, so a snip
 * whose history or cloud mark says no, or can't be read, is dropped. Any
 * other format is content of another kind: an image copied from an app.
 */
export const readSnipPng = async (
  expected: number,
  read: () => Promise<readonly MarkedItem[]>,
  sequence: ClipboardSequence
): Promise<Blob | null> =>
  await readPng(
    expected,
    read,
    sequence,
    (type) => isPng(type) || SNIP_EXTRAS.has(type.toLowerCase())
  );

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

/** A change of the Windows clipboard as the counter's helper recorded it when Windows told of it. */
export interface RecordedChange extends ClipboardChange {
  /** The helper's own clock then, in milliseconds: how long after another change this one came. */
  readonly at: number;
}

/**
 * The Windows clipboard's count now, and its latest changes as the counter's
 * helper recorded them, oldest first. `changes` is null when nothing
 * recorded them: the listener could not start, or its answer can't be read.
 */
export interface ClipboardLog {
  readonly seq: number;
  readonly changes: readonly RecordedChange[] | null;
}

/**
 * How long after Snipping Tool's change a snip's own second change, the one
 * Windows names no program for, can come. The two were 0.6 to 0.85 s apart
 * on the test PC; a slower one gets nearly twice that. A longer wait would
 * take more of what other programs copy under no name for the snip's.
 */
export const SNIP_SECOND_CHANGE_MS = 1500;

/**
 * Who made the change the clipboard holds now, for a snip asked for at
 * count `since`: `snip` when it is Snipping Tool's own, or one under no
 * program's name that the record shows right after a change Snipping Tool
 * made since then, as a snip's second change comes. `unrecorded` while the
 * listener has not told of it yet. Anything else is `other`: another
 * program's, one under no name that came late or after another program's,
 * and every change when nothing recorded them.
 */
export const changeMaker = (
  { changes, seq }: ClipboardLog,
  since: number
): "snip" | "other" | "unrecorded" => {
  if (changes === null) {
    return "other";
  }

  const index = changes.findIndex((change) => change.seq === seq);
  const change = changes[index];

  if (change === undefined) {
    return "unrecorded";
  }

  if (isSnip(change)) {
    return "snip";
  }

  const before = changes[index - 1];

  return change.owner === null &&
    before !== undefined &&
    before.seq > since &&
    isSnip(before) &&
    change.at - before.at <= SNIP_SECOND_CHANGE_MS
    ? "snip"
    : "other";
};

/**
 * Takes each snip's image off the clipboard, from the Windows helper's lines.
 * The helper names a change's owner when Windows reports the change; `read`
 * gives the image of change `seq` only while the clipboard still holds that
 * change, and null once it moved on. So a snip whose own second change came
 * before the read is read at that change: one under Snipping Tool, or one
 * under no owner while Snipping Tool made the newest named change. The image
 * is the snip's only when no other named program's later change is known
 * once `settle` has waited for its line.
 *
 * Three orders no line tells apart. Another program's line that comes later
 * than `settle` waits: its image is taken for the snip. Another program's
 * copy after the read, within `settle`: the snip is left. And a copy Windows
 * names no owner for, after a snip and before any other named program's
 * change, however late, reads as the snip's own second change.
 */
export const followSnips = <I>(
  read: (seq: number) => Promise<I | null>,
  settle: () => Promise<void>
): ((line: string) => Promise<I | null>) => {
  // Windows' count at the newest change of a named program that is not Snipping Tool, and at Snipping Tool's newest.
  let others = -1;
  let snips = -1;

  const take = async (line: string): Promise<I | null> => {
    const change = parseClipboardChange(line);

    if (change === null) {
      return null;
    }

    if (isSnip(change)) {
      snips = Math.max(snips, change.seq);
    } else if (change.owner !== null) {
      others = Math.max(others, change.seq);
    }

    if (!isSnip(change) && (change.owner !== null || others >= snips)) {
      return null;
    }

    const image = await read(change.seq);

    if (image === null) {
      return null;
    }

    await settle();

    return others > change.seq ? null : image;
  };

  return take;
};

/**
 * Hands each piece of work's result over in the order the work was started,
 * whichever is done first: `sightSnip` takes the oldest snip for the first
 * sighting, so a file that decodes late must not let the next one by.
 */
export const inTurn = (): (<T>(
  work: Promise<T>,
  hand: (result: T) => void
) => Promise<void>) => {
  let last: Promise<unknown> = Promise.resolve();

  return async (work, hand) => {
    const handed = (async (): Promise<void> => {
      const [result] = await Promise.all([work, last]);

      hand(result);
    })();

    // A hand-over that throws holds none of the later ones back.
    last = Promise.allSettled([handed]);

    await handed;
  };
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

/** A snip whose card was shown: one record per picture. */
export interface SnipShown<S extends SnipSighting> {
  /** The sighting that showed its card. */
  readonly shown: S;
  /** Its clipboard image's pixels (`snipPixels`); null while only its file was sighted. */
  readonly pixels: string | null;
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
 * One card per snip. A snip changes the clipboard once or twice under
 * Snipping Tool and, with its "Automatically save screenshots" on, makes one
 * file, in any order. `recent` holds the snips shown lately, oldest first;
 * a sighting of the same size, noticed soon before or after one of them, can
 * be that snip again:
 *
 * - a clipboard image is the snip with its pixels; or else the oldest one
 *   known by its file alone, whose pixels it then gives;
 * - a file is the oldest snip the clipboard showed that has no file yet.
 *
 * Any other sighting is a new screenshot. The oldest is the right one while
 * the clipboard's changes are handed over in their order and the files in
 * theirs (`inTurn`): when a sighting was noticed says nothing of whose it
 * is, since a file is noticed and read late.
 *
 * A file says nothing of its pixels, so three things are not told apart.
 * Of two snips of one size, the older takes a file that is the newer's when
 * its own never comes, or comes second. And a snip that is only copied,
 * soon after a screenshot of its size that was only saved, is taken for
 * that screenshot.
 */
export const sightSnip = <S extends SnipSighting>(
  recent: readonly SnipShown<S>[],
  next: S
): SnipSeen<S> => {
  // A file is read until it decodes, so its sighting can come after newer ones: it forgets none of them.
  const live = recent.filter((snip) => next.at - snip.shown.at <= SNIP_PAIR_MS);

  const near = live.filter(
    (snip) =>
      snip.shown.picture === next.picture &&
      Math.abs(next.at - snip.shown.at) <= SNIP_PAIR_MS
  );

  if (next.from === "file") {
    const unnamed = near.find((snip) => !snip.saved);

    if (unnamed === undefined) {
      return {
        card: "show",
        recent: [...live, { pixels: null, saved: true, shown: next }],
      };
    }

    return {
      card: "name",
      of: unnamed.shown,
      recent: live.map((snip) =>
        snip === unnamed ? { ...snip, saved: true } : snip
      ),
    };
  }

  const same =
    near.find((snip) => snip.pixels === next.pixels) ??
    near.find((snip) => snip.pixels === null);

  if (same === undefined) {
    return {
      card: "show",
      recent: [...live, { pixels: next.pixels, saved: false, shown: next }],
    };
  }

  return {
    card: "keep",
    recent: live.map((snip) =>
      snip === same ? { ...snip, pixels: next.pixels } : snip
    ),
  };
};
