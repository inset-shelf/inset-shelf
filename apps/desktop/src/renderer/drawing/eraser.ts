/**
 * The Eraser's Pixel mode: it cuts away the parts of marks under its round
 * tip, swept along the drag, and keeps the rest as marks of their own. It
 * stays geometric: a cut line becomes shorter lines, a cut pen stroke, box
 * or ellipse becomes pen strokes along what is left of its ink, and text
 * and pins are never cut, since half a word is unreadable.
 */
import { MARKS_MAX, POINTS_MAX } from "@shared/drawing-scene";

import {
  boxBetween,
  clipProbe,
  distanceBetween,
  distanceToSegment,
  grow,
} from "./selection";
import { apart, arrowhead, inkBounds, RECT_RADIUS } from "./sketch";
import type {
  Arrowhead,
  Bounds,
  Mark,
  PenMark,
  Point,
  SegmentMark,
  Stroke,
} from "./sketch";

/** Pixel cuts away what the tip passes over; Object takes whole marks, as Select would pick them. */
export const ERASER_MODES = ["pixel", "object"] as const;

export type EraserMode = (typeof ERASER_MODES)[number];

/** How the Eraser works and how large it is, kept apart from the ink's stroke while the window is open. */
export interface EraserSettings {
  readonly mode: EraserMode;
  readonly stroke: Stroke;
}

/** Pixel first, as the eraser of any drawing app; Bold, as the ink. */
export const FIRST_ERASER: EraserSettings = { mode: "pixel", stroke: "bold" };

/** The Eraser's diameter at each stroke width, in screen pixels at the base view. */
export const ERASER_SIZE: Readonly<Record<Stroke, number>> = {
  bold: 16,
  extra: 32,
  thin: 8,
};

/** The stretch the tip swept from one pointer sample to the next, and how far around it the tip reaches, in drawing units. */
export interface Sweep {
  readonly from: Point;
  readonly to: Point;
  readonly radius: number;
}

/** Spans of a cut shorter than this, in drawing units, are grazes and cut nothing. */
const GRAZE = 1e-6;

/** How far a curve taken as straight steps may stray from the true one, in drawing units. */
const CURVE_TOLERANCE = 0.1;

/** Two stretches of a path whose directions differ by less than this, as a sine, run straight on. */
const STRAIGHT = 1e-9;

const ELLIPSE_MIN_STEPS = 24;

const ELLIPSE_MAX_STEPS = 4096;

/** Steps for each rounded corner of a box's outline. */
const CORNER_STEPS = 8;

type Span = readonly [number, number];

const lerp = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});

/** Narrows `span` to the t where `start + t × step` lies between `low` and `high`; null when no t does. A line that only runs along an edge is outside. */
const clipSlab = (
  span: Span | null,
  start: number,
  step: number,
  low: number,
  high: number
): Span | null => {
  if (span === null) {
    return null;
  }

  if (step === 0) {
    return start <= low || start >= high ? null : span;
  }

  const a = (low - start) / step;
  const b = (high - start) / step;
  const from = Math.max(span[0], Math.min(a, b));
  const to = Math.min(span[1], Math.max(a, b));

  return from <= to ? [from, to] : null;
};

/** The t of the segment from `a` along `d` nearer than `radius` to `center`. */
const discSpan = (
  a: Point,
  d: Point,
  center: Point,
  radius: number
): Span | null => {
  const ax = a.x - center.x;
  const ay = a.y - center.y;
  const qa = d.x * d.x + d.y * d.y;
  const qb = 2 * (d.x * ax + d.y * ay);
  const qc = ax * ax + ay * ay - radius * radius;
  const root = qb * qb - 4 * qa * qc;

  // A line that only touches the disc is outside it.
  if (root <= 0) {
    return null;
  }

  const sqrt = Math.sqrt(root);

  return [(-qb - sqrt) / (2 * qa), (-qb + sqrt) / (2 * qa)];
};

/**
 * The part of the segment from `a` to `b`, as t from 0 to 1, nearer than
 * `radius` to the swept stretch: the capsule around it, its two end discs
 * and the band between. The capsule is convex, so that part is one span.
 * A segment that only touches the capsule's edge is not in it.
 */
const coveredSpan = (
  a: Point,
  b: Point,
  sweep: Sweep,
  radius: number
): Span | null => {
  const d = { x: b.x - a.x, y: b.y - a.y };
  const length = Math.hypot(d.x, d.y);

  // A repeated point: all of it or none.
  if (length === 0) {
    return distanceToSegment(a, sweep.from, sweep.to) < radius ? [0, 1] : null;
  }

  const spans = [
    discSpan(a, d, sweep.from, radius),
    discSpan(a, d, sweep.to, radius),
  ];

  const along = {
    x: sweep.to.x - sweep.from.x,
    y: sweep.to.y - sweep.from.y,
  };

  const swept = Math.hypot(along.x, along.y);

  if (swept > 0) {
    const ux = along.x / swept;
    const uy = along.y / swept;
    const rx = a.x - sweep.from.x;
    const ry = a.y - sweep.from.y;

    spans.push(
      clipSlab(
        clipSlab(
          [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY],
          rx * ux + ry * uy,
          d.x * ux + d.y * uy,
          0,
          swept
        ),
        rx * -uy + ry * ux,
        d.x * -uy + d.y * ux,
        -radius,
        radius
      )
    );
  }

  const met = spans.filter((span) => span !== null);

  if (met.length === 0) {
    return null;
  }

  const from = Math.max(0, Math.min(...met.map((span) => span[0])));
  const to = Math.min(1, Math.max(...met.map((span) => span[1])));

  return (to - from) * length > GRAZE ? [from, to] : null;
};

/** A stretch of a path the tip covers: `span` of the segment from point `index` to the next. */
interface Cut {
  readonly index: number;
  readonly span: Span;
}

/**
 * The pieces a path leaves once each cut, in the path's order, is taken
 * away, each ending exactly where its span begins or ends. The points
 * between two cuts are copied as a run, so a long stroke costs little more
 * than what the tip touches.
 */
const piecesBetween = (
  path: readonly Point[],
  cuts: readonly Cut[]
): Point[][] => {
  const pieces: Point[][] = [];
  // Where the piece being gathered begins, when a cut left it mid-segment; the path's points from `next` on follow.
  let start: Point | null = null;
  let next = 0;

  const gather = (until: number, end: Point | null): void => {
    const piece = [
      ...(start === null ? [] : [start]),
      ...path.slice(next, until),
      ...(end === null ? [] : [end]),
    ];

    // One point is no stretch of ink: the cut took all that was beside it.
    if (piece.length > 1) {
      pieces.push(piece);
    }
  };

  for (const { index, span } of cuts) {
    const a = path[index];
    const b = path[index + 1];

    if (a === undefined || b === undefined) {
      continue;
    }

    const length = Math.hypot(b.x - a.x, b.y - a.y);

    // The piece before the cut ends where the capsule begins.
    gather(index + 1, span[0] * length > GRAZE ? lerp(a, b, span[0]) : null);

    // The piece after it starts where the capsule ends.
    start = (1 - span[1]) * length > GRAZE ? lerp(a, b, span[1]) : null;
    next = index + 1;
  }

  gather(path.length, null);

  return pieces;
};

/** A closed outline's pieces with its first and last joined, when its seam, where it starts and ends, was never cut. */
const joinSeam = (
  path: readonly Point[],
  pieces: readonly (readonly Point[])[]
): readonly (readonly Point[])[] => {
  const [head] = pieces;
  const tail = pieces.at(-1);

  return pieces.length > 1 &&
    head !== undefined &&
    tail !== undefined &&
    head[0] === path[0] &&
    tail.at(-1) === path.at(-1)
    ? [[...tail, ...head.slice(1)], ...pieces.slice(1, -1)]
    : pieces;
};

/**
 * What is left of a path where the sweep passes within `radius` of it: the
 * stretches before, between and after, each cut exactly where it leaves the
 * capsule, so a long straight segment is cut through its middle too. A
 * closed path cut away from its seam joins back up there. Null when the
 * sweep passes nowhere near it.
 */
const cutPath = (
  path: readonly Point[],
  sweep: Sweep,
  radius: number,
  closed: boolean
): readonly (readonly Point[])[] | null => {
  const [first] = path;

  if (first === undefined) {
    return null;
  }

  // A pen's dot: gone when the tip covers it.
  if (path.length === 1) {
    return distanceToSegment(first, sweep.from, sweep.to) < radius ? [] : null;
  }

  const reach = grow(boxBetween(sweep.from, sweep.to), radius);
  const right = reach.x + reach.width;
  const bottom = reach.y + reach.height;
  const cuts: Cut[] = [];

  // Most of a long path is nowhere near the tip: only the stretches in the sweep's box are measured.
  for (let index = 0; index < path.length - 1; index += 1) {
    const a = path[index];
    const b = path[index + 1];

    const near =
      a !== undefined &&
      b !== undefined &&
      Math.max(a.x, b.x) >= reach.x &&
      Math.min(a.x, b.x) <= right &&
      Math.max(a.y, b.y) >= reach.y &&
      Math.min(a.y, b.y) <= bottom;

    const span = near ? coveredSpan(a, b, sweep, radius) : null;

    if (span !== null) {
      cuts.push({ index, span });
    }
  }

  if (cuts.length === 0) {
    return null;
  }

  const pieces = piecesBetween(path, cuts);

  return closed ? joinSeam(path, pieces) : pieces;
};

/** Adds a point to a path. The point before it goes when the path runs straight on through it, so a straight stretch stays two points however it was stepped. */
const extend = (path: Point[], point: Point): void => {
  const a = path.at(-2);
  const b = path.at(-1);

  if (a !== undefined && b !== undefined) {
    const ab = { x: b.x - a.x, y: b.y - a.y };
    const bc = { x: point.x - b.x, y: point.y - b.y };

    const straight =
      Math.abs(ab.x * bc.y - ab.y * bc.x) <=
        STRAIGHT * Math.hypot(ab.x, ab.y) * Math.hypot(bc.x, bc.y) &&
      ab.x * bc.x + ab.y * bc.y >= 0;

    if (straight) {
      path.pop();
    }
  }

  path.push(point);
};

/**
 * A pen stroke's ink, as the page draws it (render.ts): from its first
 * point, a curve through each point to the middle of the next two, and
 * straight to its last. Each curve is taken in steps fine enough to stray at
 * most CURVE_TOLERANCE from it. A point given twice is a corner the page
 * draws straight to and from, so the path of a stroke made by `cornered` is
 * the path it was made from.
 */
const curvePath = (points: readonly Point[]): readonly Point[] => {
  const [first, ...rest] = points;

  if (first === undefined) {
    return [];
  }

  const path = [first];
  let start = first;

  for (const [index, control] of rest.entries()) {
    const next = rest[index + 1];
    const end = next === undefined ? control : lerp(control, next, 0.5);

    // A curve whose middle point is one of its ends is a straight line.
    const curved =
      (control.x !== start.x || control.y !== start.y) &&
      (control.x !== end.x || control.y !== end.y);

    // A curve strays from n even steps by a quarter of its bend over n².
    const bend = Math.hypot(
      start.x - 2 * control.x + end.x,
      start.y - 2 * control.y + end.y
    );

    const steps = curved
      ? Math.max(1, Math.ceil(Math.sqrt(bend / (4 * CURVE_TOLERANCE))))
      : 1;

    for (let step = 1; step < steps; step += 1) {
      const t = step / steps;

      extend(path, lerp(lerp(start, control, t), lerp(control, end, t), t));
    }

    extend(path, end);
    start = end;
  }

  return path;
};

/** A pen stroke's points for a path it is to draw exactly: each point between the ends twice, so the page's smoothing runs straight through it. */
const cornered = (path: readonly Point[]): readonly Point[] => {
  const points: Point[] = [];

  for (const [index, point] of path.entries()) {
    points.push(point);

    if (index > 0 && index < path.length - 1) {
      points.push(point);
    }
  }

  return points;
};

/** A box's outline, its corners rounded as the page draws them, from the middle of its top edge round and back. */
const boxOutline = (mark: SegmentMark): readonly Point[] => {
  const left = Math.min(mark.from.x, mark.to.x);
  const top = Math.min(mark.from.y, mark.to.y);
  const right = Math.max(mark.from.x, mark.to.x);
  const bottom = Math.max(mark.from.y, mark.to.y);
  const radius = Math.min(RECT_RADIUS, (right - left) / 2, (bottom - top) / 2);

  const corners = [
    { x: right - radius, y: top + radius },
    { x: right - radius, y: bottom - radius },
    { x: left + radius, y: bottom - radius },
    { x: left + radius, y: top + radius },
  ];

  const points: Point[] = [{ x: (left + right) / 2, y: top }];

  for (const [index, corner] of corners.entries()) {
    const start = -Math.PI / 2 + (index * Math.PI) / 2;

    for (let step = 0; step <= CORNER_STEPS; step += 1) {
      const angle = start + ((step / CORNER_STEPS) * Math.PI) / 2;

      points.push({
        x: corner.x + Math.cos(angle) * radius,
        y: corner.y + Math.sin(angle) * radius,
      });
    }
  }

  points.push({ x: (left + right) / 2, y: top });

  // A square corner repeats its point; one is enough.
  return points.filter(
    (point, index) =>
      index === 0 ||
      point.x !== points[index - 1]?.x ||
      point.y !== points[index - 1]?.y
  );
};

/** An ellipse's outline, in steps fine enough that it strays at most CURVE_TOLERANCE from the true one. */
const ellipseOutline = (mark: SegmentMark): readonly Point[] => {
  const cx = (mark.from.x + mark.to.x) / 2;
  const cy = (mark.from.y + mark.to.y) / 2;
  const rx = Math.abs(mark.to.x - mark.from.x) / 2;
  const ry = Math.abs(mark.to.y - mark.from.y) / 2;

  // A chord's sagitta is about r × (π / steps)² / 2.
  const steps = Math.min(
    ELLIPSE_MAX_STEPS,
    Math.max(
      ELLIPSE_MIN_STEPS,
      Math.ceil(Math.PI * Math.sqrt(Math.max(rx, ry) / (2 * CURVE_TOLERANCE)))
    )
  );

  return Array.from({ length: steps + 1 }, (_, step) => {
    const angle = (step / steps) * Math.PI * 2;

    return {
      x: cx + Math.cos(angle) * rx,
      y: cy + Math.sin(angle) * ry,
    };
  });
};

/** Which side of the line through `a` and `b` a point lies. */
const side = (a: Point, b: Point, point: Point): number =>
  (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x);

/** Whether the tip overlaps an arrow's filled head. */
const touchesHead = (head: Arrowhead, sweep: Sweep): boolean => {
  const corners = [head.left, head.tip, head.right] as const;

  const sides = corners.map((corner, index) =>
    side(corner, corners[(index + 1) % 3] ?? corner, sweep.from)
  );

  const inside =
    sides.every((each) => each >= 0) || sides.every((each) => each <= 0);

  return (
    inside ||
    corners.some(
      (corner, index) =>
        distanceBetween(sweep, {
          from: corner,
          to: corners[(index + 1) % 3] ?? corner,
        }) < sweep.radius
    )
  );
};

/**
 * An arrow as the sweep leaves it. It is drawn as a shaft, which stops at
 * the head's base, and a filled head, so each is cut as itself and no piece
 * has ink the arrow did not. The shaft is cut as a line is. The head has no
 * pieces: touched, it goes whole; untouched, it stays as large as it was, on
 * the piece of the shaft that still reaches it, or alone.
 */
const cutArrow = (
  mark: SegmentMark,
  sweep: Sweep
): readonly SegmentMark[] | null => {
  const head = arrowhead(mark.from, mark.to, mark.width);

  // An arrow with no length draws nothing.
  if (head === null) {
    return null;
  }

  const headless = touchesHead(head, sweep);

  // An arrow no longer than its head is all head.
  if (
    Math.hypot(head.base.x - mark.from.x, head.base.y - mark.from.y) <= GRAZE
  ) {
    return headless ? [] : null;
  }

  const shaft = [mark.from, head.base];
  const pieces = cutPath(shaft, sweep, sweep.radius + mark.width / 2, false);

  if (pieces === null && !headless) {
    return null;
  }

  const lines = (pieces ?? [shaft]).map((piece): SegmentMark => ({
    ...mark,
    from: piece[0] ?? mark.from,
    kind: "line",
    to: piece.at(-1) ?? head.base,
  }));

  if (headless) {
    return lines;
  }

  const last = lines.at(-1);

  // From anywhere on the shaft the arrow is longer than its head, so the head is the same.
  return last?.to === head.base
    ? [...lines.slice(0, -1), { ...mark, from: last.from }]
    : [...lines, { ...mark, from: head.base }];
};

const inkPaths = new WeakMap<PenMark | SegmentMark, readonly Point[]>();

/** The path a pen stroke's, box's or ellipse's ink follows. It is worked out once for each mark, which never changes: the drag tests it at every sample. */
const inkPath = (mark: PenMark | SegmentMark): readonly Point[] => {
  const kept = inkPaths.get(mark);

  if (kept !== undefined) {
    return kept;
  }

  let path: readonly Point[] = [];

  if (mark.kind === "pen") {
    path = curvePath(mark.points);
  } else {
    path = mark.kind === "rect" ? boxOutline(mark) : ellipseOutline(mark);
  }

  inkPaths.set(mark, path);

  return path;
};

/** A pen stroke that draws exactly `path`, in the ink and width of the mark it was cut from. Its path is known, so the next sample of the drag does not work it out again. */
const penAlong = (
  path: readonly Point[],
  from: PenMark | SegmentMark
): PenMark => {
  const piece: PenMark = {
    color: from.color,
    kind: "pen",
    points: cornered(path),
    width: from.width,
  };

  inkPaths.set(piece, path);

  return piece;
};

/**
 * One mark as the sweep leaves it: null when it is untouched, otherwise
 * what is left (nothing, when all of it went). A cut reaches the stroke's
 * centre line within half its width of the tip's edge, so the ink left
 * ends, with its round cap, about at the tip's edge. Every piece stays,
 * however short: its round caps still show outside the tip. A pen stroke
 * is cut along its ink as drawn, and its pieces, as a box's or an
 * ellipse's, are pen strokes that draw exactly what is left of it.
 */
export const cutMark = (mark: Mark, sweep: Sweep): readonly Mark[] | null => {
  if (mark.kind === "pin" || mark.kind === "text") {
    return null;
  }

  const box = inkBounds(mark);

  // Most marks are nowhere near the tip: their boxes say so without a look at their points.
  if (
    box === null ||
    apart(box, grow(boxBetween(sweep.from, sweep.to), sweep.radius))
  ) {
    return null;
  }

  const radius = sweep.radius + mark.width / 2;

  // A box's or an ellipse's outline is closed; what is left of either, as of a pen stroke, is pen strokes.
  if (mark.kind === "pen" || mark.kind === "rect" || mark.kind === "ellipse") {
    return (
      cutPath(inkPath(mark), sweep, radius, mark.kind !== "pen")?.map((path) =>
        penAlong(path, mark)
      ) ?? null
    );
  }

  if (mark.kind === "arrow") {
    return cutArrow(mark, sweep);
  }

  return (
    cutPath([mark.from, mark.to], sweep, radius, false)?.map(
      (piece): SegmentMark => ({
        ...mark,
        from: piece[0] ?? mark.from,
        to: piece.at(-1) ?? mark.to,
      })
    ) ?? null
  );
};

/**
 * The marks as the sweep leaves them, each cut mark's pieces in its place,
 * so the stacking and the pins' numbers stay; the same marks when it cut
 * nothing. A cut that would take the drawing past the MARKS_MAX a saved
 * drawing may hold, or leave a pen stroke of more than POINTS_MAX points,
 * is refused, and that mark stays whole.
 */
export const cutMarks = (
  marks: readonly Mark[],
  sweep: Sweep
): readonly Mark[] => {
  let count = marks.filter((mark) => mark.kind !== "pin").length;
  let cut = false;
  const next: Mark[] = [];

  for (const mark of marks) {
    const pieces = cutMark(mark, sweep);

    const saves =
      pieces !== null &&
      count - 1 + pieces.length <= MARKS_MAX &&
      pieces.every(
        (piece) => piece.kind !== "pen" || piece.points.length <= POINTS_MAX
      );

    if (pieces === null || !saves) {
      next.push(mark);
      continue;
    }

    count += pieces.length - 1;
    cut = true;
    next.push(...pieces);
  }

  return cut ? next : marks;
};

/**
 * The Eraser held down in Pixel mode: the marks as cut so far, shown live,
 * and made one step when it is let go. `base` is the marks it began on: an
 * Undo under the drag goes back past them, and the cut is dropped.
 */
export interface CutGesture {
  readonly kind: "cut";
  /** Where the pointer last was, so the next sample sweeps from there. */
  readonly at: Point;
  readonly base: readonly Mark[];
  readonly marks: readonly Mark[];
  /** The tip's radius, in drawing units. */
  readonly radius: number;
}

/** The Eraser pressed in Pixel mode: it cuts at once under the tip. */
export const startCut = (
  marks: readonly Mark[],
  at: Point,
  radius: number
): CutGesture => ({
  at,
  base: marks,
  kind: "cut",
  marks: cutMarks(marks, { from: at, radius, to: at }),
  radius,
});

/**
 * The cut dragged on through `points`, from one sample to the next. The
 * tip cuts only on its way through `page`, the part of the drawing the
 * page shows: a drag may leave the page, and what is past its edge is not
 * seen.
 */
export const cutAlong = (
  gesture: CutGesture,
  points: readonly Point[],
  page: Bounds
): CutGesture => {
  let { at, marks } = gesture;

  for (const to of points) {
    const shown = clipProbe({ from: at, to }, page);

    if (shown !== null) {
      marks = cutMarks(marks, { ...shown, radius: gesture.radius });
    }

    at = to;
  }

  return { ...gesture, at, marks };
};
