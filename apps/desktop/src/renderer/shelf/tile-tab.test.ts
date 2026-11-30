import { describe, expect, it } from "vite-plus/test";

import { tabTarget } from "./tile-tab";

const LABELS = ["Move pins", "label 1", "label 2"];

/** A pinned image entry that also holds a file: the entry's own picture, then the file and its ×. */
const OWN_THEN_FILE = {
  labels: LABELS,
  pinned: 0,
  tiles: [["own"], ["file", "remove file"]],
};

/** A pinned attached picture between the entry's own and a file. */
const PICTURE_BETWEEN = {
  labels: LABELS,
  pinned: 1,
  tiles: [["own"], ["picture", "remove picture"], ["file", "remove file"]],
};

describe(tabTarget, () => {
  it("goes from the entry's own picture to its pin labels, though another tile follows it", () => {
    expect(tabTarget(OWN_THEN_FILE, "own", false)).toBe("Move pins");
  });

  it("goes from the last pin label on to the tile after the picture's", () => {
    expect(tabTarget(OWN_THEN_FILE, "label 2", false)).toBe("file");
    expect(tabTarget(PICTURE_BETWEEN, "label 2", false)).toBe("file");
  });

  it("goes back from the first of the pin labels to their picture's tile, not to the last tile", () => {
    expect(tabTarget(OWN_THEN_FILE, "Move pins", true)).toBe("own");
    expect(tabTarget(PICTURE_BETWEEN, "Move pins", true)).toBe(
      "remove picture"
    );
  });

  it("passes an attached picture's × before its pin labels", () => {
    expect(tabTarget(PICTURE_BETWEEN, "picture", false)).toBeNull();
    expect(tabTarget(PICTURE_BETWEEN, "remove picture", false)).toBe(
      "Move pins"
    );
  });

  it("leaves Tab to the page between the labels, between other tiles and out of Attachments", () => {
    expect(tabTarget(OWN_THEN_FILE, "Move pins", false)).toBeNull();
    expect(tabTarget(OWN_THEN_FILE, "label 2", true)).toBeNull();
    expect(tabTarget(OWN_THEN_FILE, "own", true)).toBeNull();
    expect(tabTarget(OWN_THEN_FILE, "file", false)).toBeNull();
    expect(tabTarget(PICTURE_BETWEEN, "own", false)).toBeNull();
  });

  it("leaves Tab to the page when the labels are the last tile's, where they already follow it", () => {
    const last = { ...PICTURE_BETWEEN, pinned: 2 };

    expect(tabTarget(last, "remove file", false)).toBeNull();
    expect(tabTarget(last, "Move pins", true)).toBeNull();
    expect(tabTarget(last, "label 2", false)).toBeNull();
  });

  it("leaves Tab to the page when no pin labels show, or from a stop that is none of these", () => {
    const none = { labels: [], pinned: null, tiles: OWN_THEN_FILE.tiles };

    expect(tabTarget(none, "own", false)).toBeNull();
    expect(tabTarget(none, "file", true)).toBeNull();
    expect(tabTarget(OWN_THEN_FILE, "Add to item", true)).toBeNull();
  });
});
