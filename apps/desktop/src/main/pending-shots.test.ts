import { describe, expect, it } from "vite-plus/test";

import { DRAWING_PIXELS_PER_DIP } from "./drawing-save";
import {
  createPendingShots,
  shotBase,
  shotEdit,
  shotPixelsPerDip,
} from "./pending-shots";
import type { PendingShot } from "./pending-shots";

const shot = (id: string): PendingShot<string> => ({
  attachment: { heightPx: 1, id, thumbUrl: "", widthPx: 1 },
  image: `image ${id}`,
  via: "screenshot",
});

describe(createPendingShots, () => {
  it("hands over the shots named, in the order named, once", () => {
    const shots = createPendingShots<string>();

    shots.add(shot("a"));
    shots.add(shot("b"));

    expect(shots.take(["b", "a", "missing"]).map((s) => s.image)).toStrictEqual(
      ["image b", "image a"]
    );
    expect(shots.take(["a"])).toStrictEqual([]);
    expect(shots.size()).toBe(0);
  });

  it("lets go of the oldest past the limit", () => {
    const shots = createPendingShots<string>(2);

    shots.add(shot("a"));
    shots.add(shot("b"));
    shots.add(shot("c"));

    expect(shots.get("a")).toBeUndefined();
    expect(shots.size()).toBe(2);
  });

  it("keeps only the shots something can still name", () => {
    const shots = createPendingShots<string>();

    shots.add(shot("a"));
    shots.add(shot("b"));
    shots.retain(["b"]);

    expect(shots.get("a")).toBeUndefined();
    expect(shots.get("b")?.image).toBe("image b");

    shots.drop(["b"]);

    expect(shots.size()).toBe(0);
  });
});

describe(shotEdit, () => {
  const line = {
    color: "red",
    from: { x: 0, y: 0 },
    kind: "line",
    to: { x: 4, y: 4 },
    width: 3,
  } as const;

  it("keeps the picture as taken under the marks, however often it is edited", () => {
    const first = shotEdit(shot("a"), [line], []);

    expect(first?.base).toBe("image a");

    const drawn = { ...shot("a"), edit: first, image: "drawn a" };

    expect(shotEdit(drawn, [line], [{ x: 1, y: 1 }])?.base).toBe("image a");
    expect(shotBase(drawn)).toBe("image a");
  });

  it("keeps a drawing a drawing: nothing under its marks, however often it is edited", () => {
    const drawing: PendingShot<string> = {
      ...shot("d"),
      edit: { base: null, marks: [line], pins: [] },
      image: "drawn d",
      via: "drawing",
    };

    expect(shotBase(drawing)).toBeNull();
    expect(shotEdit(drawing, [line, line], [])?.base).toBeNull();
    // Even emptied, it stays a drawing to open again.
    expect(shotEdit(drawing, [], [])).toStrictEqual({
      base: null,
      marks: [],
      pins: [],
    });
  });

  it("drops the edit once no mark or pin is left", () => {
    expect(shotEdit(shot("a"), [], [])).toBeUndefined();
    expect(shotBase(shot("a"))).toBe("image a");
  });
});

describe(shotPixelsPerDip, () => {
  it("keeps a drawing at the drawing window's export scale, as a drawing made on the shelf, and a picture at one pixel per DIP", () => {
    expect(shotPixelsPerDip({ ...shot("d"), via: "drawing" })).toBe(
      DRAWING_PIXELS_PER_DIP
    );
    expect(shotPixelsPerDip(shot("s"))).toBe(1);
    expect(shotPixelsPerDip({ ...shot("p"), via: "paste" })).toBe(1);
  });
});
