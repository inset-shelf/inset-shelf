import type { ComposerAttachment } from "@shared/contracts";
import type { StrokeMark } from "@shared/drawing-scene";
import type { Pin } from "@shared/shelf";

import { DRAWING_PIXELS_PER_DIP } from "./drawing-save";

/**
 * What the drawing window did to a waiting picture: the picture as taken,
 * and the marks drawn into `image` and the pins over it, so it opens again
 * with them editable and is saved with them.
 */
export interface ShotEdit<Image> {
  /** None under a drawing: its marks are all there is. */
  readonly base: Image | null;
  /** In the picture's pixels, as `base` is one pixel per DIP. */
  readonly marks: readonly StrokeMark[];
  readonly pins: readonly Pin[];
}

/** A picture waiting in a composer: what the page shows, and what main saves with the note. */
export interface PendingShot<Image> {
  readonly attachment: ComposerAttachment;
  /** What is shown and saved: the picture with any marks drawn in. */
  readonly image: Image;
  readonly via: "paste" | "screenshot" | "drawing";
  /** Set once the drawing window saved marks or pins on it. */
  readonly edit?: ShotEdit<Image>;
}

export interface PendingShots<Image> {
  readonly add: (shot: PendingShot<Image>) => void;
  readonly get: (id: string) => PendingShot<Image> | undefined;
  /** The shots named, in the order named; each is gone from here once taken. */
  readonly take: (ids: readonly string[]) => readonly PendingShot<Image>[];
  readonly drop: (ids: readonly string[]) => void;
  /** Lets go of every shot but these, when nothing else can still name them. */
  readonly retain: (ids: readonly string[]) => void;
  readonly size: () => number;
}

/**
 * Pictures held in main until the note they wait beside is saved or let go.
 * The page only ever holds their ids and thumbnails, so a big screenshot
 * crosses the process boundary once. Past `limit` the oldest goes first, so a
 * page that never says it let go can't hold memory forever.
 */
export const createPendingShots = <Image>(limit = 20): PendingShots<Image> => {
  const shots = new Map<string, PendingShot<Image>>();

  return {
    add: (shot) => {
      shots.delete(shot.attachment.id);
      shots.set(shot.attachment.id, shot);

      for (const id of shots.keys()) {
        if (shots.size <= limit) {
          break;
        }

        shots.delete(id);
      }
    },
    drop: (ids) => {
      for (const id of ids) {
        shots.delete(id);
      }
    },
    get: (id) => shots.get(id),
    retain: (ids) => {
      const kept = new Set(ids);

      for (const id of shots.keys()) {
        if (!kept.has(id)) {
          shots.delete(id);
        }
      }
    },
    size: () => shots.size,
    take: (ids) =>
      ids.flatMap((id) => {
        const shot = shots.get(id);

        if (shot === undefined) {
          return [];
        }

        shots.delete(id);

        return [shot];
      }),
  };
};

/**
 * What a save in the drawing window leaves on a waiting picture: the
 * picture as taken stays under the marks however often it is edited.
 * Undefined once no mark or pin is left, so it saves as it was taken.
 */
export const shotEdit = <Image>(
  shot: PendingShot<Image>,
  marks: readonly StrokeMark[],
  pins: readonly Pin[]
): ShotEdit<Image> | undefined => {
  // A drawing has nothing under its marks, and stays a drawing even emptied.
  if (shot.via === "drawing") {
    return { base: null, marks, pins };
  }

  return marks.length === 0 && pins.length === 0
    ? undefined
    : { base: shot.edit?.base ?? shot.image, marks, pins };
};

/** The picture the drawing window opens a waiting picture on: as taken, its marks apart; none for a drawing. */
export const shotBase = <Image>(shot: PendingShot<Image>): Image | null =>
  shot.via === "drawing" ? null : (shot.edit?.base ?? shot.image);

/**
 * Its pixels per DIP: a drawing keeps the drawing window's export scale, as a New Drawing made on
 * the shelf does, so its pins open where they were placed; a screenshot or pasted picture is one.
 */
export const shotPixelsPerDip = <Image>({ via }: PendingShot<Image>): number =>
  via === "drawing" ? DRAWING_PIXELS_PER_DIP : 1;
