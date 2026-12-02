import { shownFolder } from "@shared/file-origin";
import { PICTURE_KIND } from "@shared/shelf";
import type {
  Attachment,
  ImageItem,
  ShelfItem,
  Step,
  WindowRef,
} from "@shared/shelf";

import { fileSizeText, whenText } from "./format";

/** A metadata badge on a row's quiet line. */
export type RowBadge =
  | { readonly kind: "due"; readonly due: string }
  | { readonly kind: "steps"; readonly done: number; readonly total: number }
  | { readonly kind: "windows"; readonly count: number }
  | { readonly kind: "pins"; readonly count: number };

/** A list the open row shows: its first entries, and how many more only details show. */
export interface RowList {
  readonly shown: number;
  readonly more: number;
}

/** The steps an open row lists, and the rest: how many, and how many of those are done. */
export interface RowStepList {
  readonly shown: readonly Step[];
  readonly more: number;
  readonly moreDone: number;
}

/**
 * What an open row shows besides its words, each part only once it is set
 * and each under its own cap (ROW_CAPS): no part's share depends on
 * another's or on the list's height.
 */
export interface RowOpen {
  /** The labelled pins. */
  readonly pins: RowList | null;
  readonly description: boolean;
  /** Steps that hold words, those still to do first. */
  readonly steps: RowStepList | null;
  readonly windows: number;
  readonly links: boolean;
}

/**
 * The picture a closed row shows at its trailing end, and how many of the
 * item's attachments it leaves for the open row: the item's own picture,
 * else an attachment (the first picture, else the first file), else the
 * first linked window of a note that has no source.
 */
export type RowPreview =
  | {
      readonly kind: "picture";
      readonly item: ImageItem;
      readonly more: number;
    }
  | {
      readonly kind: "attachment";
      readonly attachment: Attachment;
      readonly more: number;
    }
  | { readonly kind: "window"; readonly window: WindowRef; readonly more: 0 };

/**
 * Everything a row shows besides its words, decided in one place. A row
 * shows its words and one quiet line; the rest appears once it is set, and
 * the lists only while the row is open.
 */
export interface RowParts {
  /** At most three, most telling first: due, step progress, linked windows, pins. */
  readonly badges: readonly RowBadge[];
  /**
   * Where the badges sit. A closed row carries them on its second line,
   * which says where the item came from, or what it is. An open file without
   * a source carries them on its name's line. Any other open row without a
   * source has no line for them but its foot, so they sit there, before
   * Details, and take no line of their own.
   */
  readonly badgesOn: "source" | "file" | "foot";
  /** Null while the row is closed. */
  readonly open: RowOpen | null;
  /** The open row's first attachments as tiles, and how many more only details show; null when the item has none or the row is closed. */
  readonly strip: RowList | null;
  /** Null while the row is open, or when the item has no picture to show. */
  readonly preview: RowPreview | null;
}

/** How much of each part an open row shows: the picture's height in pixels, the words' lines before Show more, and how many pins and steps it lists. */
export const ROW_CAPS = {
  description: 10,
  picture: 192,
  pins: 3,
  steps: 5,
  title: 3,
  words: 10,
} as const;

const MAX_BADGES = 3;

/** An open text row's links take one line each once its description passes this many lines. */
export const LINKS_FOLD_AFTER = 3;

/**
 * The open row's one line of linked windows, in pixels. WindowStrip
 * (item-meta.tsx) draws its thumbnails, its gap and the room for "+N" from
 * these, and windowsThatFit counts with them, so the two can't drift apart.
 */
export const WINDOW_STRIP = {
  /** Between two thumbnails, and between the last one and the words of "+N". */
  gap: 6,
  /** The room "+N" has after that gap: enough for "+25". */
  more: 30,
  thumb: { height: 32, width: 48 },
} as const;

/** How many linked windows fit on the open row's one line of thumbnails `width` wide, leaving room for "+N" when some don't. */
export const windowsThatFit = (width: number, total: number): number => {
  const { gap, more, thumb } = WINDOW_STRIP;
  const step = thumb.width + gap;
  const all = Math.floor((width + gap) / step);

  return total <= all ? total : Math.max(0, Math.floor((width - more) / step));
};

/** How many attachments a row shows as tiles; the rest are a "+N" that opens details. */
export const ROW_STRIP_MAX = 3;

const rowList = (count: number, max: number): RowList | null =>
  count === 0
    ? null
    : { more: Math.max(0, count - max), shown: Math.min(count, max) };

/** Steps that hold words; an empty one being typed doesn't count. */
export const filledSteps = (steps: readonly Step[]): readonly Step[] =>
  steps.filter((step) => step.text.trim() !== "");

/** The ids of the checked steps, as the open row takes them when it opens. */
export const checkedSteps = (steps: readonly Step[]): ReadonlySet<string> =>
  new Set(steps.flatMap((step) => (step.done ? [step.id] : [])));

/**
 * The steps an open row lists, first to last: those still to do when it
 * opened, then those checked by then, each group in its stored order, so
 * what its cap leaves out is done work before open work. A step ticked in
 * the open row stays where it is until the row opens again, so nothing
 * moves under the pointer or the keyboard.
 */
export const rowSteps = (
  steps: readonly Step[],
  checkedAtOpen: ReadonlySet<string>
): readonly Step[] => {
  const filled = filledSteps(steps);

  return [
    ...filled.filter((step) => !checkedAtOpen.has(step.id)),
    ...filled.filter((step) => checkedAtOpen.has(step.id)),
  ];
};

const labelledPins = (item: ShelfItem): number =>
  item.kind === "image"
    ? item.pins.filter((pin) => pin.label !== undefined).length
    : 0;

const badgesOf = (item: ShelfItem, open: boolean): readonly RowBadge[] => {
  const steps = filledSteps(item.steps);
  const pins = item.kind === "image" ? item.pins.length : 0;
  const badges: RowBadge[] = [];

  if (item.due !== null) {
    badges.push({ due: item.due, kind: "due" });
  }

  // An open row lists its steps and windows, so it leaves out their counts.
  if (!open && steps.length > 0) {
    badges.push({
      done: steps.filter((step) => step.done).length,
      kind: "steps",
      total: steps.length,
    });
  }

  if (!open && item.windows.length > 0) {
    badges.push({ count: item.windows.length, kind: "windows" });
  }

  // An open row with labelled pins lists them, so it leaves out their count too.
  if (pins > 0 && !(open && labelledPins(item) > 0)) {
    badges.push({ count: pins, kind: "pins" });
  }

  return badges.slice(0, MAX_BADGES);
};

const badgesOn = (item: ShelfItem, open: boolean): RowParts["badgesOn"] => {
  if (!open || item.context !== null) {
    return "source";
  }

  return item.kind === "file" ? "file" : "foot";
};

const previewOf = (item: ShelfItem): RowPreview | null => {
  const { attachments } = item;

  if (item.kind === "image") {
    return { item, kind: "picture", more: attachments.length };
  }

  const attachment =
    attachments.find((each) => each.kind === "image") ?? attachments[0];

  if (attachment !== undefined) {
    return { attachment, kind: "attachment", more: attachments.length - 1 };
  }

  const [window] = item.windows;

  return item.kind === "text" && item.context === null && window !== undefined
    ? { kind: "window", more: 0, window }
    : null;
};

/** A part of a row's second line; `searched` when a search looks at its words (shelf.ts searchableText), so it marks them there. */
export interface KindPart {
  readonly text: string;
  readonly searched: boolean;
  /** A folder loses its start when it doesn't fit, so its nearest folders show; other words lose their end. */
  readonly cut?: "start";
}

const said = (text: string): KindPart => ({ searched: false, text });
const found = (text: string): KindPart => ({ searched: true, text });

/**
 * What a row's second line says when the item has no source, in the parts
 * it shows with " · " between: a linked window's app, a file's folder from
 * `home` and its size (after its name, when a title takes the first line),
 * what kind of picture it is and the display it was taken on, or what kind
 * of note. A picture whose first line already says its kind gives its
 * display, else when it was added.
 */
export const kindLine = (
  item: ShelfItem,
  now: Date,
  home: string | null
): readonly KindPart[] => {
  if (item.kind === "text") {
    const [window] = item.windows;
    const name = window?.app ?? window?.title ?? null;

    if (name !== null) {
      return [found(name)];
    }

    if (window !== undefined) {
      return [said("Linked window")];
    }

    return [said(item.via === "typed" ? "Note" : "Selection")];
  }

  if (item.kind === "file") {
    const named = item.title === null ? [] : [found(item.file.name)];

    const folder: readonly KindPart[] =
      item.origin === undefined
        ? []
        : [{ ...found(shownFolder(item.origin, home)), cut: "start" }];

    return [...named, ...folder, said(fileSizeText(item.file.bytes))];
  }

  if (item.title === null && item.note === "") {
    return [
      item.source === null
        ? said(whenText(item.createdAt, now))
        : found(item.source),
    ];
  }

  const kind = said(PICTURE_KIND[item.via]);

  return item.source === null ? [kind] : [kind, found(item.source)];
};

const stepList = (
  steps: readonly Step[],
  checkedAtOpen: ReadonlySet<string>
): RowStepList | null => {
  const listed = rowSteps(steps, checkedAtOpen);
  const rest = listed.slice(ROW_CAPS.steps);

  return listed.length === 0
    ? null
    : {
        more: rest.length,
        moreDone: rest.filter((step) => step.done).length,
        shown: listed.slice(0, ROW_CAPS.steps),
      };
};

const openOf = (
  item: ShelfItem,
  checkedAtOpen: ReadonlySet<string>
): RowOpen => ({
  description: item.description.trim() !== "",
  links: item.kind === "text" && item.links.length > 0,
  pins: rowList(labelledPins(item), ROW_CAPS.pins),
  steps: stepList(item.steps, checkedAtOpen),
  windows: item.windows.length,
});

/** How an open text row lists the links its words held, if it has any. */
export type RowLinks = "none" | "listed" | "folded";

/** The links on one line each once the description takes more than LINKS_FOLD_AFTER lines whole (its own Clamp counts them). */
export const linksOf = (
  open: RowOpen | null,
  descriptionLines: number
): RowLinks => {
  if (open?.links !== true) {
    return "none";
  }

  return open.description && descriptionLines > LINKS_FOLD_AFTER
    ? "folded"
    : "listed";
};

/** `checkedAtOpen`: the steps checked when the row opened (checkedSteps), which the row lists last. */
export const rowParts = (
  item: ShelfItem,
  open: boolean,
  checkedAtOpen: ReadonlySet<string> = checkedSteps(item.steps)
): RowParts => ({
  badges: badgesOf(item, open),
  badgesOn: badgesOn(item, open),
  open: open ? openOf(item, checkedAtOpen) : null,
  preview: open ? null : previewOf(item),
  strip: open ? rowList(item.attachments.length, ROW_STRIP_MAX) : null,
});
