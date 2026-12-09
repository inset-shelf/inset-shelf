import {
  MARKS_MAX,
  parseSceneFile,
  POINTS_MAX,
  sceneFileText,
} from "@shared/drawing-scene";
import { describe, expect, it } from "vite-plus/test";

import { cutAlong, cutMark, cutMarks, startCut } from "./eraser";
import type { Sweep } from "./eraser";
import { toScene } from "./scene-marks";
import {
  distanceToSegment,
  gestureMarks,
  NOTHING,
  releaseGesture,
} from "./selection";
import { arrowhead } from "./sketch";
import type { Mark, PenMark, Point, SegmentMark, TextMark } from "./sketch";

const measure = (text: string, size: number): number =>
  (text.length * size) / 2;

/** All of the drawing, for a drag the page shows whole. */
const EVERYWHERE = { height: 2e6, width: 2e6, x: -1e6, y: -1e6 };

/** A click of the tip at a point. */
const at = (x: number, y: number, radius = 5): Sweep => ({
  from: { x, y },
  radius,
  to: { x, y },
});

/** A sweep of a radius-4 tip from x = 0 to x = 100, along the row `y`. */
const along = (y: number): Sweep => ({
  from: { x: 0, y },
  radius: 4,
  to: { x: 100, y },
});

const pen = (points: readonly (readonly [number, number])[]): PenMark => ({
  color: "red",
  kind: "pen",
  points: points.map(([x, y]) => ({ x, y })),
  width: 2,
});

const segment = (
  kind: SegmentMark["kind"],
  from: readonly [number, number],
  to: readonly [number, number],
  width = 2
): SegmentMark => ({
  color: "blue",
  from: { x: from[0], y: from[1] },
  kind,
  to: { x: to[0], y: to[1] },
  width,
});

const round = (point: Point): readonly [number, number] => [
  Math.round(point.x * 1000) / 1000,
  Math.round(point.y * 1000) / 1000,
];

/** Each piece as its kind and points, rounded. */
const piecesOf = (marks: readonly Mark[] | null) =>
  marks?.map((mark) => {
    if (mark.kind === "pen") {
      return { kind: mark.kind, points: mark.points.map(round) };
    }

    if (mark.kind === "text" || mark.kind === "pin") {
      return { kind: mark.kind };
    }

    return { from: round(mark.from), kind: mark.kind, to: round(mark.to) };
  }) ?? null;

const between = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});

/**
 * A pen stroke as the page draws it (render.ts): from its first point, a
 * curve through each point to the middle of the next two, and straight to
 * its last, here as `steps` points along each stretch.
 */
const drawn = (points: readonly Point[], steps: number): readonly Point[] => {
  const [first, ...rest] = points;

  if (first === undefined) {
    return [];
  }

  const path = [first];
  let start = first;

  for (const [index, control] of rest.entries()) {
    const next = rest[index + 1];
    const end = next === undefined ? control : between(control, next, 0.5);
    const from = start;

    for (let step = 1; step <= steps; step += 1) {
      const t = step / steps;

      path.push(
        between(between(from, control, t), between(control, end, t), t)
      );
    }

    start = end;
  }

  return path;
};

/** How far a point is from a path. */
const offPath = (point: Point, path: readonly Point[]): number =>
  Math.min(
    ...path
      .slice(1)
      .map((b, index) => distanceToSegment(point, path[index] ?? b, b))
  );

/** The furthest any of the marks, as pen strokes drawn, strays from the path. */
const furthestOff = (marks: readonly Mark[], path: readonly Point[]): number =>
  Math.max(
    ...marks.flatMap((mark) =>
      mark.kind === "pen"
        ? drawn(mark.points, 8).map((point) => offPath(point, path))
        : [Number.POSITIVE_INFINITY]
    )
  );

/** How many marks a saved scene file of these holds, read back as a save would; null when it fails to read. */
const saved = (marks: readonly Mark[]) =>
  parseSceneFile(
    new TextEncoder().encode(
      sceneFileText(
        marks.flatMap((mark) => (mark.kind === "pin" ? [] : [toScene(mark)]))
      )
    )
  )?.length ?? null;

describe(cutMark, () => {
  it("cuts a pen stroke through the middle of one long segment, exactly at the tip's edge widened by half the stroke", () => {
    expect(
      piecesOf(
        cutMark(
          pen([
            [0, 0],
            [100, 0],
          ]),
          at(50, 0)
        )
      )
    ).toStrictEqual([
      {
        kind: "pen",
        points: [
          [0, 0],
          [44, 0],
        ],
      },
      {
        kind: "pen",
        points: [
          [56, 0],
          [100, 0],
        ],
      },
    ]);
  });

  it("trims a pen stroke at its end, keeping its ink and width", () => {
    const stroke = pen([
      [0, 0],
      [50, 0],
      [100, 0],
    ]);

    const [piece] = cutMark(stroke, at(100, 0)) ?? [];

    expect([
      piecesOf(piece === undefined ? [] : [piece]),
      piece?.kind === "pen" && piece.color,
      piece?.kind === "pen" && piece.width,
    ]).toStrictEqual([
      [
        {
          kind: "pen",
          points: [
            [0, 0],
            [94, 0],
          ],
        },
      ],
      "red",
      2,
    ]);
  });

  it("cuts a pen stroke where its ink is drawn, smoothed, not along the straight lines between its points", () => {
    // Drawn, it curves from (0, 0) through (37.5, 12.5) to (50, 50), well inside its corner at (50, 0).
    const corner = pen([
      [0, 0],
      [50, 0],
      [50, 100],
    ]);

    const pieces = cutMark(corner, at(37.5, 12.5, 4)) ?? [];

    expect([
      pieces.map((piece) => piece.kind),
      cutMark(corner, at(50, 0, 4)),
      // Each piece ends where the curve leaves the tip, 5 from its middle.
      pieces.map(
        (piece) =>
          piece.kind === "pen" &&
          [piece.points[0], piece.points.at(-1)].map(
            (end) =>
              end !== undefined &&
              Math.round(Math.hypot(end.x - 37.5, end.y - 12.5) * 100) / 100
          )
      ),
    ]).toStrictEqual([
      ["pen", "pen"],
      null,
      [
        [39.53, 5],
        [5, 88.39],
      ],
    ]);
  });

  it("keeps what is left of a cut pen stroke drawn as it was, however often it is cut again", () => {
    const wave = pen([
      [0, 0],
      [40, 60],
      [90, -20],
      [140, 70],
      [200, 0],
      [260, 40],
    ]);

    const curve = drawn(wave.points, 256);
    const middle = curve[400] ?? { x: 0, y: 0 };
    const once = cutMark(wave, at(middle.x, middle.y, 6)) ?? [];
    let marks: readonly Mark[] = once;

    // Nibbled back from its end, a little at a time, as a slow drag along it does.
    for (const tip of curve.slice(900).toReversed()) {
      marks = cutMarks(marks, at(tip.x, tip.y, 3));
    }

    expect([
      once.length,
      furthestOff(once, curve) < 0.11,
      marks.length,
      furthestOff(marks, curve) < 0.11,
    ]).toStrictEqual([2, true, 2, true]);
  });

  it("takes a pen stroke the tip covers whole, and a dot under it", () => {
    expect([
      cutMark(
        pen([
          [0, 0],
          [4, 0],
        ]),
        at(2, 0)
      ),
      cutMark(pen([[0, 0]]), at(3, 0)),
      cutMark(pen([[0, 0]]), at(30, 0)),
    ]).toStrictEqual([[], [], null]);
  });

  it("leaves a mark the tip passes beside alone, as the same mark", () => {
    expect(
      cutMark(
        pen([
          [0, 0],
          [100, 0],
        ]),
        at(50, 7)
      )
    ).toBeNull();
  });

  it("reaches a stroke by its width: a thick one is cut where a thin one at the same place is missed", () => {
    // 8 from the centre line: a 2 wide line is 6 away from the tip's reach, an 8 wide one 9, √17 each side.
    const reach = Math.sqrt(9 * 9 - 8 * 8);

    expect([
      cutMark(segment("line", [0, 0], [100, 0], 2), at(50, 8)),
      piecesOf(cutMark(segment("line", [0, 0], [100, 0], 8), at(50, 8))),
    ]).toStrictEqual([
      null,
      [
        { from: [0, 0], kind: "line", to: round({ x: 50 - reach, y: 0 }) },
        { from: round({ x: 50 + reach, y: 0 }), kind: "line", to: [100, 0] },
      ],
    ]);
  });

  it("cuts across a whole drag, not only at its samples", () => {
    const sweep: Sweep = {
      from: { x: 50, y: -100 },
      radius: 4,
      to: { x: 50, y: 100 },
    };

    expect(
      piecesOf(cutMark(segment("line", [0, 0], [100, 0]), sweep))
    ).toStrictEqual([
      { from: [0, 0], kind: "line", to: [45, 0] },
      { from: [55, 0], kind: "line", to: [100, 0] },
    ]);
  });

  it("splits an arrow into a line and the arrow that keeps the tip", () => {
    expect(
      piecesOf(cutMark(segment("arrow", [0, 0], [100, 0]), at(30, 0)))
    ).toStrictEqual([
      { from: [0, 0], kind: "line", to: [24, 0] },
      { from: [36, 0], kind: "arrow", to: [100, 0] },
    ]);
  });

  it("takes an arrow's head when the tip touches it, and leaves the shaft as it was drawn: a line to the head's base", () => {
    const arrow = segment("arrow", [0, 0], [100, 0]);

    expect([
      // The head is 8 long and 4.8 to each side of the shaft, which stops at its base, x 92.
      piecesOf(cutMark(arrow, at(100, 0))),
      // A touch on its wing.
      piecesOf(cutMark(arrow, at(94, 8))),
      // And on the wing of a thick arrow, whose shaft stops at x 76.
      piecesOf(cutMark(segment("arrow", [0, 0], [100, 0], 6), at(78, 15, 4))),
    ]).toStrictEqual([
      [{ from: [0, 0], kind: "line", to: [92, 0] }],
      [{ from: [0, 0], kind: "line", to: [92, 0] }],
      [{ from: [0, 0], kind: "line", to: [76, 0] }],
    ]);
  });

  it("keeps an arrow's head as large as it was when the shaft is cut just before it", () => {
    const arrow = segment("arrow", [0, 0], [100, 0], 6);
    // The tip's edge stops at x 75, short of the head's base at 76; the cut reaches the shaft's end.
    const pieces = cutMark(arrow, at(71, 0, 4)) ?? [];
    const headed = pieces.find((piece) => piece.kind === "arrow");

    expect([
      piecesOf(pieces),
      headed?.kind === "arrow" &&
        arrowhead(headed.from, headed.to, headed.width),
      // The head left alone is whole: the tip passes it by.
      headed === undefined ? undefined : cutMark(headed, at(71, 0, 4)),
    ]).toStrictEqual([
      [
        { from: [0, 0], kind: "line", to: [64, 0] },
        { from: [76, 0], kind: "arrow", to: [100, 0] },
      ],
      arrowhead(arrow.from, arrow.to, arrow.width),
      null,
    ]);
  });

  it("never draws an arrow's pieces past its shaft or with another head, wherever it is cut", () => {
    const arrow = segment("arrow", [0, 0], [100, 0], 6);
    const head = JSON.stringify(arrowhead(arrow.from, arrow.to, arrow.width));

    const strays = Array.from({ length: 111 }, (_, x) => x - 5).flatMap((x) =>
      [-16, -8, 0, 8, 16].flatMap((y) =>
        (cutMark(arrow, at(x, y, 4)) ?? []).filter(
          (piece) =>
            piece.kind === "pen" ||
            piece.kind === "text" ||
            piece.kind === "pin" ||
            piece.from.x < 0 ||
            piece.from.x > 76 ||
            (piece.kind === "line" && piece.to.x > 76) ||
            (piece.kind === "arrow" &&
              JSON.stringify(arrowhead(piece.from, piece.to, piece.width)) !==
                head)
        )
      )
    );

    expect(strays).toStrictEqual([]);
  });

  it("takes an arrow no longer than its head whole, or not at all", () => {
    const short = segment("arrow", [0, 0], [20, 0], 6);

    expect([
      cutMark(short, at(15, 0, 2)),
      cutMark(short, at(-4, 0, 2)),
    ]).toStrictEqual([[], null]);
  });

  it("turns a cut box into its outline as pen strokes, the seam joined, and leaves an untouched box a box", () => {
    const box = segment("rect", [0, 0], [100, 60]);
    const pieces = cutMark(box, at(100, 30)) ?? [];
    const [piece] = pieces;
    const points = piece?.kind === "pen" ? piece.points : [];

    expect([
      cutMark(box, at(50, 30)),
      pieces.length,
      piece?.kind,
      round(points[0] ?? { x: 0, y: 0 }),
      round(points.at(-1) ?? { x: 0, y: 0 }),
      points.some((point) => point.x === 50 && point.y === 0),
      points.every(
        (point) =>
          point.x <= 100 && point.y <= 60 && point.x >= 0 && point.y >= 0
      ),
    ]).toStrictEqual([null, 1, "pen", [100, 36], [100, 24], true, true]);
  });

  it("samples a cut ellipse finely enough to stay on it, and cuts it in two across", () => {
    const ellipse = segment("ellipse", [0, 0], [200, 100]);

    const pieces =
      cutMark(ellipse, {
        from: { x: 100, y: -10 },
        radius: 3,
        to: { x: 100, y: 110 },
      }) ?? [];

    const off = pieces.flatMap((piece) =>
      piece.kind === "pen"
        ? piece.points.map((point) =>
            Math.abs(
              ((point.x - 100) / 100) ** 2 + ((point.y - 50) / 50) ** 2 - 1
            )
          )
        : []
    );

    expect([
      pieces.map((piece) => piece.kind),
      Math.max(...off) < 0.01,
      pieces.every(
        (piece) =>
          piece.kind === "pen" && piece.width === 2 && piece.color === "blue"
      ),
    ]).toStrictEqual([["pen", "pen"], true, true]);
  });

  it("never cuts text or pins", () => {
    const label: TextMark = {
      at: { x: 0, y: 0 },
      color: "ink",
      kind: "text",
      size: 20,
      text: "Hi",
    };

    expect([
      cutMark(label, at(5, 5, 50)),
      cutMark({ at: { x: 0, y: 0 }, kind: "pin" }, at(0, 0, 50)),
    ]).toStrictEqual([null, null]);
  });

  it("keeps a fragment too short to drag, since its round caps still show outside the tip", () => {
    expect(
      piecesOf(
        cutMark(
          pen([
            [0, 0],
            [100, 0],
          ]),
          at(93, 0)
        )
      )
    ).toStrictEqual([
      {
        kind: "pen",
        points: [
          [0, 0],
          [87, 0],
        ],
      },
      {
        kind: "pen",
        points: [
          [99, 0],
          [100, 0],
        ],
      },
    ]);
  });

  it("leaves a line alone when the tip only runs along its edge, and cuts it once they overlap", () => {
    const line = segment("line", [0, 0], [100, 0], 6);

    expect([
      cutMark(line, along(7)),
      cutMark(line, at(50, 7, 4)),
      cutMark(pen([[50, 0]]), at(50, 5, 4)),
      cutMark(line, along(6.9)),
    ]).toStrictEqual([null, null, null, []]);
  });
});

describe(cutMarks, () => {
  it("puts the pieces where the mark was, so the stacking and the pins stay, and gives back the same marks when nothing is cut", () => {
    const before = segment("line", [0, 50], [100, 50]);
    const cut = segment("line", [0, 0], [100, 0]);
    const pin: Mark = { at: { x: 10, y: 10 }, kind: "pin" };
    const marks = [before, cut, pin];

    const next = cutMarks(marks, at(50, 0));

    expect([
      next[0] === before,
      next.slice(1, 3).map((mark) => mark.kind),
      next[3] === pin,
      cutMarks(marks, at(50, 25)) === marks,
    ]).toStrictEqual([true, ["line", "line"], true, true]);
  });

  it("refuses a cut that would take the drawing past what a save may hold, so it always saves", () => {
    const filler = segment("line", [0, 500], [1, 500]);
    const cut = segment("line", [0, 0], [100, 0]);
    const pins: Mark[] = [{ at: { x: 0, y: 0 }, kind: "pin" }];

    const full = [
      ...Array.from({ length: MARKS_MAX - 1 }, () => filler),
      cut,
      ...pins,
    ];

    const roomy = full.slice(1);

    const refused = cutMarks(full, at(50, 0));
    const allowed = cutMarks(roomy, at(50, 0));

    expect([
      refused === full,
      saved(refused),
      allowed.length,
      saved(allowed),
    ]).toStrictEqual([true, MARKS_MAX, roomy.length + 1, MARKS_MAX]);
  });

  it("refuses a cut that would leave a pen stroke with more points than a save may hold", () => {
    // A zigzag is drawn as curves, and a cut keeps each as several straight steps.
    const zigzag = pen(
      Array.from(
        { length: POINTS_MAX * 0.7 },
        (_, index): readonly [number, number] => [
          index,
          index % 2 === 0 ? 0 : 3,
        ]
      )
    );

    const short = pen(
      Array.from({ length: 100 }, (_, index): readonly [number, number] => [
        index,
        index % 2 === 0 ? 0 : 3,
      ])
    );

    const refused = cutMarks([zigzag], at(0, 0));
    const allowed = cutMarks([short], at(0, 0));

    expect([
      refused[0] === zigzag,
      saved(refused),
      allowed[0] === short,
      saved(allowed),
    ]).toStrictEqual([true, 1, false, 1]);
  });

  it("rules a long stroke far from the tip out by its box, without a walk of its points", () => {
    const long = pen(
      Array.from(
        { length: POINTS_MAX },
        (_, index): readonly [number, number] => [
          index % 1000,
          Math.floor(index / 1000),
        ]
      )
    );

    const marks = [long];

    const far: Sweep = {
      from: { x: -500, y: -500 },
      radius: 8,
      to: { x: -400, y: -450 },
    };

    // The first look works the box out.
    const first = cutMarks(marks, far);
    const start = performance.now();
    let same = true;

    for (let turn = 0; turn < 1000; turn += 1) {
      same &&= cutMarks(marks, far) === marks;
    }

    // A walk of its points each time took 5 s; by its box, a millisecond.
    expect([
      first === marks,
      same,
      performance.now() - start < 500,
      cutMarks(marks, at(500, 50)) === marks,
    ]).toStrictEqual([true, true, true, false]);
  });

  it("never makes a piece with more points than its stroke, nor a point outside it", () => {
    const points = Array.from(
      { length: 1000 },
      (_, index): readonly [number, number] => [index, 0]
    );

    const stroke = pen(points);

    const pieces = cutMarks([stroke], {
      from: { x: 300, y: -50 },
      radius: 40,
      to: { x: 700, y: 50 },
    });

    const largest = Math.max(
      ...pieces.map((mark) => (mark.kind === "pen" ? mark.points.length : 0))
    );

    const inside = pieces.every(
      (mark) =>
        mark.kind === "pen" &&
        mark.points.every(
          (point) => point.x >= 0 && point.x <= 999 && point.y === 0
        )
    );

    expect([
      pieces.length,
      largest <= stroke.points.length,
      largest <= POINTS_MAX,
      inside,
    ]).toStrictEqual([2, true, true, true]);
  });
});

describe("the Pixel eraser's drag", () => {
  const stroke = pen([
    [0, 0],
    [200, 0],
  ]);

  const box = segment("rect", [50, 50], [150, 150]);
  const arrow = segment("arrow", [0, 200], [200, 200]);
  const marks: readonly Mark[] = [stroke, box, arrow];

  it("shows the cut live, and letting go makes it one step", () => {
    const start = startCut(marks, { x: 100, y: -20 }, 4);

    const dragged = cutAlong(
      start,
      [
        { x: 100, y: 100 },
        { x: 100, y: 220 },
      ],
      EVERYWHERE
    );

    const shown = gestureMarks(marks, NOTHING, dragged, measure);
    const released = releaseGesture(marks, NOTHING, dragged, measure);

    expect([
      start.marks === marks,
      shown.map((mark) => mark.kind),
      released.marks === shown,
      released.selection,
    ]).toStrictEqual([
      true,
      ["pen", "pen", "pen", "pen", "line", "arrow"],
      true,
      NOTHING,
    ]);
  });

  it("makes no step for a drag that cut nothing, and drops its cut when an Undo under it changed the marks", () => {
    const nothing = cutAlong(
      startCut(marks, { x: 300, y: 300 }, 4),
      [{ x: 320, y: 320 }],
      EVERYWHERE
    );

    const cut = cutAlong(
      startCut(marks, { x: 100, y: -20 }, 4),
      [{ x: 100, y: 20 }],
      EVERYWHERE
    );

    const undone = [stroke];

    expect([
      releaseGesture(marks, NOTHING, nothing, measure).marks === marks,
      gestureMarks(undone, NOTHING, cut, measure) === undone,
      releaseGesture(undone, NOTHING, cut, measure).marks === undone,
    ]).toStrictEqual([true, true, true]);
  });

  it("cuts nothing off the page: a drag out past its edge and along it leaves the marks by the edge, and cuts again on its way back in", () => {
    const page = { height: 300, width: 300, x: 0, y: 0 };
    const edge = segment("line", [0, 2], [200, 2]);
    const start = startCut([edge], { x: 250, y: 50 }, 4);

    // Out past the top at x 250, beside the line, along the outside over it, and back in at x 100.
    const out = cutAlong(start, [{ x: 250, y: -70 }], page);
    const outside = cutAlong(out, [{ x: 100, y: -70 }], page);
    const back = cutAlong(outside, [{ x: 100, y: 50 }], page);

    expect([
      outside.marks === start.marks,
      outside.at,
      piecesOf(back.marks),
    ]).toStrictEqual([
      true,
      { x: 100, y: -70 },
      [
        { from: [0, 2], kind: "line", to: [95, 2] },
        { from: [105, 2], kind: "line", to: [200, 2] },
      ],
    ]);
  });

  it("never cuts again at a cut's end while the pointer rests there", () => {
    const start = startCut(marks, { x: 100, y: 0 }, 4);

    const rested = cutAlong(
      start,
      [
        { x: 100, y: 0 },
        { x: 100, y: 0 },
      ],
      EVERYWHERE
    );

    expect([start.marks === marks, rested.marks === start.marks]).toStrictEqual(
      [false, true]
    );
  });
});
