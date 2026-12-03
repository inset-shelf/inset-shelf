import { firstPicture, leadAttachment } from "@shared/entry";
import { shownFolder } from "@shared/file-origin";
import type {
  AttachedImage,
  Attachment,
  ItemContext,
  ShelfItem,
  Step,
  WindowRef,
} from "@shared/shelf";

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
 * entry's attachments it leaves for the open row: its first picture, else
 * its first file, else the first linked window of an entry that has no
 * source.
 */
export type RowPreview =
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
   * which says where the item came from. An open row without a source has
   * no line for them but its foot, so they sit there, before Details, and
   * take no line of their own.
   */
  readonly badgesOn: "source" | "foot";
  /** Null while the row is closed. */
  readonly open: RowOpen | null;
  /** The first picture, which the open row shows large with its pins; null while the row is closed, or when the entry holds no picture. */
  readonly picture: AttachedImage | null;
  /** The attachments the open row shows as tiles: all but its large picture. Empty while the row is closed. */
  readonly tiles: readonly Attachment[];
  /** How many tiles the open row shows, and how many more only details show; null when it has none or the row is closed. */
  readonly strip: RowList | null;
  /** Null while the row is open, or when the item has no picture to show. */
  readonly preview: RowPreview | null;
}

/** How much of each part an open row shows: the picture's height in pixels, the lines of the words before Show more and of the name of an entry without words, and how many pins and steps it lists. */
export const ROW_CAPS = {
  description: 10,
  name: 3,
  picture: 192,
  pins: 3,
  steps: 5,
  words: 10,
} as const;

const MAX_BADGES = 3;

/** An open row's links take one line each once its description passes this many lines. */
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

/** The pins of the picture a row stands for: its first. */
const pinsOf = (item: ShelfItem) => firstPicture(item)?.pins ?? [];

const labelledPins = (item: ShelfItem): number =>
  pinsOf(item).filter((pin) => pin.label !== undefined).length;

const badgesOf = (item: ShelfItem, open: boolean): readonly RowBadge[] => {
  const steps = filledSteps(item.steps);
  const pins = pinsOf(item).length;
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

/** The folder a file entry was added from, as the system wrote it. */
const originOf = (item: ShelfItem): string | null =>
  item.via === "file" ? (item.attachments[0]?.origin ?? null) : null;

/** The context an entry was captured in, unless it names nothing to show. */
const contextOf = (item: ShelfItem): ItemContext | null => {
  const { context } = item;

  return context === null ||
    (context.app ?? context.title ?? context.url ?? context.code) === null
    ? null
    : context;
};

const badgesOn = (item: ShelfItem, open: boolean): RowParts["badgesOn"] =>
  !open || contextOf(item) !== null || originOf(item) !== null
    ? "source"
    : "foot";

const previewOf = (item: ShelfItem): RowPreview | null => {
  const attachment = leadAttachment(item);

  if (attachment !== null) {
    return {
      attachment,
      kind: "attachment",
      more: item.attachments.length - 1,
    };
  }

  const [window] = item.windows;

  return item.context === null && window !== undefined
    ? { kind: "window", more: 0, window }
    : null;
};

/** Where a row's second line says its entry came from; null gives the row no second line. */
export type RowSource =
  | { readonly kind: "context"; readonly context: ItemContext }
  /** From home as "~" (file-origin.ts shownFolder). */
  | { readonly kind: "folder"; readonly folder: string }
  | null;

/** The app, site or code file an entry was captured from, else the folder a file was added from. */
export const rowSource = (item: ShelfItem, home: string | null): RowSource => {
  const context = contextOf(item);

  if (context !== null) {
    return { context, kind: "context" };
  }

  const origin = originOf(item);

  return origin === null
    ? null
    : { folder: shownFolder(origin, home), kind: "folder" };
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
  links: item.links.length > 0,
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
): RowParts => {
  const picture = open ? firstPicture(item) : null;

  const tiles = open
    ? item.attachments.filter((each) => each.id !== picture?.id)
    : [];

  return {
    badges: badgesOf(item, open),
    badgesOn: badgesOn(item, open),
    open: open ? openOf(item, checkedAtOpen) : null,
    picture,
    preview: open ? null : previewOf(item),
    strip: open ? rowList(tiles.length, ROW_STRIP_MAX) : null,
    tiles,
  };
};
