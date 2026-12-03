import type { ComposerAttachment } from "@shared/contracts";

/** A picture waiting in a composer: what the page shows, and what main saves with the note. */
export interface PendingShot<Image> {
  readonly attachment: ComposerAttachment;
  readonly image: Image;
  readonly via: "paste" | "screenshot";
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
