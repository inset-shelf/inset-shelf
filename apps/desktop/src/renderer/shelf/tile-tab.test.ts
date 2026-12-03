import { describe, expect, it } from "vite-plus/test";

import { tabTarget } from "./tile-tab";

const LABELS = ["label 1", "label 2", "label 3"];

/** A pinned image entry that also holds a file: the entry's own picture, then the file and its ×. */
const OWN_THEN_FILE = {
  labels: LABELS,
  pinned: 0,
  selected: 0,
  tiles: [["own"], ["file", "remove file"]],
  withPins: [0],
};

/** A pinned attached picture between the entry's own and a file. */
const PICTURE_BETWEEN = {
  labels: LABELS,
  pinned: 1,
  selected: 1,
  tiles: [["own"], ["picture", "remove picture"], ["file", "remove file"]],
  withPins: [1],
};

/** The entry's own pinned picture, a pinned attached picture, then a file: the page shows one picture's labels at a time. */
const TWO_PINNED = {
  labelsOf: [
    ["own label 1", "own label 2", "own label 3"],
    ["picture label 1", "picture label 2"],
  ],
  tiles: [["own"], ["picture", "remove picture"], ["file", "remove file"]],
  withPins: [0, 1],
};

/** A file, a pinned picture, then a file and a picture with no pins: the tiles after the pinned picture take none of the labels for their own. */
const PINNED_BEFORE_OTHERS = {
  labelsOf: [[], ["board label 1", "board label 2"]],
  tiles: [
    ["keys", "remove keys"],
    ["board", "remove board"],
    ["quote", "remove quote"],
    ["desk", "remove desk"],
  ],
  withPins: [1],
};

type Entry = typeof PINNED_BEFORE_OTHERS;

interface Keyboard {
  readonly at: string;
  /** The tile that last took the keyboard. */
  readonly selected: number | null;
}

/** The page with that tile selected: it shows the selected picture's pin labels, else the first pinned picture's. */
const pageOf = (entry: Entry, selected: number | null) => {
  const pinned =
    selected !== null && entry.withPins.includes(selected)
      ? selected
      : (entry.withPins[0] ?? null);

  return {
    labels: pinned === null ? [] : (entry.labelsOf[pinned] ?? []),
    pinned,
    selected,
    tiles: entry.tiles,
    withPins: entry.withPins,
  };
};

/** The keyboard on `stop`: a tile that takes it is selected, as on the page. */
const moved = (entry: Entry, { selected }: Keyboard, stop: string) => {
  const tile = entry.tiles.findIndex((stops) => stops[0] === stop);

  return { at: stop, selected: tile === -1 ? selected : tile };
};

/** One Tab, or Shift+Tab, on that page; "out" once it leaves Attachments. */
const pressed = (entry: Entry, keyboard: Keyboard, back: boolean): Keyboard => {
  const stops = pageOf(entry, keyboard.selected);
  const page = [...stops.tiles.flat(), ...stops.labels];
  const target = tabTarget(stops, keyboard.at, back);

  if (target === null) {
    return moved(
      entry,
      keyboard,
      page[page.indexOf(keyboard.at) + (back ? -1 : 1)] ?? "out"
    );
  }

  if ("stop" in target) {
    return moved(entry, keyboard, target.stop);
  }

  return {
    at:
      entry.labelsOf[target.labelsOf]?.at(target.end === "last" ? -1 : 0) ??
      "out",
    selected: target.labelsOf,
  };
};

/** Every stop from `start` until the keyboard leaves Attachments, with Tab or with Shift+Tab. `selected` is the tile selected when it comes in from outside. */
const walk = (
  entry: Entry,
  start: string,
  back: boolean,
  selected: number | null = null
): string[] => {
  let keyboard = moved(entry, { at: start, selected }, start);
  const stops = [keyboard.at];

  while (keyboard.at !== "out" && stops.length < 40) {
    keyboard = pressed(entry, keyboard, back);
    stops.push(keyboard.at);
  }

  return stops;
};

describe(tabTarget, () => {
  it("goes from the entry's own picture to its pin labels, though another tile follows it", () => {
    expect(tabTarget(OWN_THEN_FILE, "own", false)).toStrictEqual({
      stop: "label 1",
    });
  });

  it("goes from the last pin label on to the tile after the picture's", () => {
    expect(tabTarget(OWN_THEN_FILE, "label 3", false)).toStrictEqual({
      stop: "file",
    });
    expect(tabTarget(PICTURE_BETWEEN, "label 3", false)).toStrictEqual({
      stop: "file",
    });
  });

  it("goes back from the first of the pin labels to their picture's tile, not to the last tile", () => {
    expect(tabTarget(OWN_THEN_FILE, "label 1", true)).toStrictEqual({
      stop: "own",
    });
    expect(tabTarget(PICTURE_BETWEEN, "label 1", true)).toStrictEqual({
      stop: "remove picture",
    });
  });

  it("passes an attached picture's × before its pin labels", () => {
    expect(tabTarget(PICTURE_BETWEEN, "picture", false)).toBeNull();
    expect(tabTarget(PICTURE_BETWEEN, "remove picture", false)).toStrictEqual({
      stop: "label 1",
    });
  });

  it("leaves Tab to the page between the labels, between other tiles and out of Attachments", () => {
    expect(tabTarget(OWN_THEN_FILE, "label 1", false)).toBeNull();
    expect(tabTarget(OWN_THEN_FILE, "label 3", true)).toBeNull();
    expect(tabTarget(OWN_THEN_FILE, "own", true)).toBeNull();
    expect(tabTarget(OWN_THEN_FILE, "file", false)).toBeNull();
    expect(tabTarget(PICTURE_BETWEEN, "own", false)).toBeNull();
  });

  it("leaves Tab to the page when the labels are the last tile's, where they already follow it", () => {
    const last = { ...PICTURE_BETWEEN, pinned: 2, selected: 2, withPins: [2] };

    expect(tabTarget(last, "remove file", false)).toBeNull();
    expect(tabTarget(last, "label 1", true)).toBeNull();
    expect(tabTarget(last, "label 3", false)).toBeNull();
  });

  it("leaves Tab to the page when no pin labels show, or from a stop that is none of these", () => {
    const none = {
      labels: [],
      pinned: null,
      selected: null,
      tiles: OWN_THEN_FILE.tiles,
      withPins: [],
    };

    expect(tabTarget(none, "own", false)).toBeNull();
    expect(tabTarget(none, "file", true)).toBeNull();
    expect(tabTarget(OWN_THEN_FILE, "Add to item", true)).toBeNull();
  });

  it("goes back from the tile after a picture's to the last of that picture's pin labels, which the page doesn't show", () => {
    expect(tabTarget(pageOf(TWO_PINNED, 2), "file", true)).toStrictEqual({
      end: "last",
      labelsOf: 1,
    });
    expect(tabTarget(pageOf(TWO_PINNED, 1), "picture", true)).toStrictEqual({
      end: "last",
      labelsOf: 0,
    });
  });

  it("goes from a picture's × to the first of its pin labels when the page shows another picture's", () => {
    expect(
      tabTarget(pageOf(TWO_PINNED, 0), "remove picture", false)
    ).toStrictEqual({ end: "first", labelsOf: 1 });
  });

  it("leaves Tab to the page around the labels of a picture that isn't the selected tile: they follow the last tile, and Add to item follows them", () => {
    const onDesk = pageOf(PINNED_BEFORE_OTHERS, 3);

    expect(tabTarget(onDesk, "remove desk", false)).toBeNull();
    expect(tabTarget(onDesk, "board label 2", false)).toBeNull();
    expect(tabTarget(onDesk, "board label 1", true)).toBeNull();
  });

  it("walks the same stops back with Shift+Tab that Tab walked forward", () => {
    const forward = walk(TWO_PINNED, "own", false);

    expect(forward).toStrictEqual([
      "own",
      "own label 1",
      "own label 2",
      "own label 3",
      "picture",
      "remove picture",
      "picture label 1",
      "picture label 2",
      "file",
      "remove file",
      "own label 1",
      "own label 2",
      "own label 3",
      "out",
    ]);
    expect(walk(TWO_PINNED, "own label 3", true, 2)).toStrictEqual([
      ...forward.slice(0, -1).toReversed(),
      "out",
    ]);
  });

  it("leaves Attachments after the last tile and the labels under it, and comes back in the same way, when a pinned picture comes before tiles with no pins", () => {
    const forward = walk(PINNED_BEFORE_OTHERS, "keys", false);

    expect(forward).toStrictEqual([
      "keys",
      "remove keys",
      "board",
      "remove board",
      "board label 1",
      "board label 2",
      "quote",
      "remove quote",
      "desk",
      "remove desk",
      "board label 1",
      "board label 2",
      "out",
    ]);
    expect(walk(PINNED_BEFORE_OTHERS, "board label 2", true, 3)).toStrictEqual([
      ...forward.slice(0, -1).toReversed(),
      "out",
    ]);
  });
});
