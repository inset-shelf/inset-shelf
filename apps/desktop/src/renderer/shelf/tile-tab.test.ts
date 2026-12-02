import { describe, expect, it } from "vite-plus/test";

import { tabTarget } from "./tile-tab";

const LABELS = ["Move pins", "label 1", "label 2"];

/** A pinned image entry that also holds a file: the entry's own picture, then the file and its ×. */
const OWN_THEN_FILE = {
  labels: LABELS,
  pinned: 0,
  tiles: [["own"], ["file", "remove file"]],
  withPins: [0],
};

/** A pinned attached picture between the entry's own and a file. */
const PICTURE_BETWEEN = {
  labels: LABELS,
  pinned: 1,
  tiles: [["own"], ["picture", "remove picture"], ["file", "remove file"]],
  withPins: [1],
};

/** The entry's own pinned picture, a pinned attached picture, then a file: the page shows one picture's labels at a time. */
const TWO_PINNED = {
  tiles: [["own"], ["picture", "remove picture"], ["file", "remove file"]],
  withPins: [0, 1],
};

const LABELS_OF = [
  ["own Move pins", "own label 1", "own label 2"],
  ["picture Move pins", "picture label 1"],
];

interface Keyboard {
  readonly at: string;
  /** Which tile's pin labels the page shows. */
  readonly pinned: number | null;
}

/** The keyboard on `stop`: a tile that takes it takes the pin labels for its own, as on the page. */
const moved = ({ pinned }: Keyboard, stop: string): Keyboard => {
  const tile = TWO_PINNED.tiles.findIndex((stops) => stops[0] === stop);

  if (tile === -1) {
    return { at: stop, pinned };
  }

  return { at: stop, pinned: TWO_PINNED.withPins.includes(tile) ? tile : null };
};

/** One Tab, or Shift+Tab, on that page. */
const pressed = (keyboard: Keyboard, back: boolean): Keyboard => {
  const { at, pinned } = keyboard;
  const labels = pinned === null ? [] : (LABELS_OF[pinned] ?? []);
  const page = [...TWO_PINNED.tiles.flat(), ...labels];
  const target = tabTarget({ ...TWO_PINNED, labels, pinned }, at, back);

  if (target === null) {
    return moved(keyboard, page[page.indexOf(at) + (back ? -1 : 1)] ?? "out");
  }

  if ("stop" in target) {
    return moved(keyboard, target.stop);
  }

  return {
    at: LABELS_OF[target.labelsOf]?.at(target.end === "last" ? -1 : 0) ?? "out",
    pinned: target.labelsOf,
  };
};

/** Every stop from `start` over `presses` of Tab, or of Shift+Tab. */
const walk = (start: string, back: boolean, presses: number): string[] => {
  let keyboard = moved({ at: start, pinned: null }, start);
  const stops = [keyboard.at];

  for (let press = 0; press < presses; press += 1) {
    keyboard = pressed(keyboard, back);
    stops.push(keyboard.at);
  }

  return stops;
};

describe(tabTarget, () => {
  it("goes from the entry's own picture to its pin labels, though another tile follows it", () => {
    expect(tabTarget(OWN_THEN_FILE, "own", false)).toStrictEqual({
      stop: "Move pins",
    });
  });

  it("goes from the last pin label on to the tile after the picture's", () => {
    expect(tabTarget(OWN_THEN_FILE, "label 2", false)).toStrictEqual({
      stop: "file",
    });
    expect(tabTarget(PICTURE_BETWEEN, "label 2", false)).toStrictEqual({
      stop: "file",
    });
  });

  it("goes back from the first of the pin labels to their picture's tile, not to the last tile", () => {
    expect(tabTarget(OWN_THEN_FILE, "Move pins", true)).toStrictEqual({
      stop: "own",
    });
    expect(tabTarget(PICTURE_BETWEEN, "Move pins", true)).toStrictEqual({
      stop: "remove picture",
    });
  });

  it("passes an attached picture's × before its pin labels", () => {
    expect(tabTarget(PICTURE_BETWEEN, "picture", false)).toBeNull();
    expect(tabTarget(PICTURE_BETWEEN, "remove picture", false)).toStrictEqual({
      stop: "Move pins",
    });
  });

  it("leaves Tab to the page between the labels, between other tiles and out of Attachments", () => {
    expect(tabTarget(OWN_THEN_FILE, "Move pins", false)).toBeNull();
    expect(tabTarget(OWN_THEN_FILE, "label 2", true)).toBeNull();
    expect(tabTarget(OWN_THEN_FILE, "own", true)).toBeNull();
    expect(tabTarget(OWN_THEN_FILE, "file", false)).toBeNull();
    expect(tabTarget(PICTURE_BETWEEN, "own", false)).toBeNull();
  });

  it("leaves Tab to the page when the labels are the last tile's, where they already follow it", () => {
    const last = { ...PICTURE_BETWEEN, pinned: 2, withPins: [2] };

    expect(tabTarget(last, "remove file", false)).toBeNull();
    expect(tabTarget(last, "Move pins", true)).toBeNull();
    expect(tabTarget(last, "label 2", false)).toBeNull();
  });

  it("leaves Tab to the page when no pin labels show, or from a stop that is none of these", () => {
    const none = {
      labels: [],
      pinned: null,
      tiles: OWN_THEN_FILE.tiles,
      withPins: [],
    };

    expect(tabTarget(none, "own", false)).toBeNull();
    expect(tabTarget(none, "file", true)).toBeNull();
    expect(tabTarget(OWN_THEN_FILE, "Add to item", true)).toBeNull();
  });

  it("goes back from the tile after a picture's to the last of that picture's pin labels, which the page no longer shows", () => {
    const onFile = { ...TWO_PINNED, labels: [], pinned: null };
    const onPicture = { ...TWO_PINNED, labels: LABELS_OF[1] ?? [], pinned: 1 };

    expect(tabTarget(onFile, "file", true)).toStrictEqual({
      end: "last",
      labelsOf: 1,
    });
    expect(tabTarget(onPicture, "picture", true)).toStrictEqual({
      end: "last",
      labelsOf: 0,
    });
  });

  it("goes from a picture's × to the first of its pin labels when the page shows another picture's", () => {
    const onOwn = { ...TWO_PINNED, labels: LABELS_OF[0] ?? [], pinned: 0 };

    expect(tabTarget(onOwn, "remove picture", false)).toStrictEqual({
      end: "first",
      labelsOf: 1,
    });
  });

  it("walks the same stops back with Shift+Tab that Tab walked forward", () => {
    const forward = walk("own", false, 9);

    expect(forward).toStrictEqual([
      "own",
      "own Move pins",
      "own label 1",
      "own label 2",
      "picture",
      "remove picture",
      "picture Move pins",
      "picture label 1",
      "file",
      "remove file",
    ]);
    expect(walk("remove file", true, 9)).toStrictEqual(forward.toReversed());
  });
});
