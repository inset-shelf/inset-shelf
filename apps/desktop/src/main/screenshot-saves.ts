import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

import { detailOps, hasDetails } from "@shared/capture-details";
import type { CaptureDetails } from "@shared/capture-details";
import type {
  AttachResult,
  ScreenshotView,
  ShotPlaced,
  ShotSaveTo,
} from "@shared/contracts";
import { attachmentIn, ENTRY_KIND, entryName, hasWords } from "@shared/entry";
import { resolveSectionId, TEXT_MAX } from "@shared/shelf";
import type {
  AttachmentId,
  ItemId,
  SectionId,
  ItemContext,
  ShelfDoc,
  ShelfImage,
  ShelfItem,
  ShelfOp,
} from "@shared/shelf";

import { withinWait } from "./quit-hold";
import { reportSaveError } from "./save-error";
import type { WriteResult } from "./shelf-store";

/** How much of an item's words the screenshot card names it by, under its only Retry. */
const CARD_LABEL = 40;

/** A press of the card's only Retry adding to “…” that reached main after the shelf came to show the screenshot on another item. */
export const CARD_RETARGETED =
  "The card now names another item, so nothing was added. Look again and choose.";

/** A press of that Retry that reached main after the item it named was deleted. */
export const CARD_TARGET_GONE =
  "The item the card named was deleted, so nothing was added.";

/** A press of that Retry that reached main after the user took the screenshot off the item. */
export const CARD_CLEARED =
  "The card no longer names that item, so nothing was added.";

/** What a press of that Retry that missed its item says: the shelf shows the screenshot on another, on none, or the item is gone. */
const missedNotice = (named: ItemId | null, exists: boolean): string => {
  if (!exists) {
    return CARD_TARGET_GONE;
  }

  return named === null ? CARD_CLEARED : CARD_RETARGETED;
};

/** A press of an add that found the screenshot on the shelf in another place, when it reached main or once its picture file was written: it stays there, and the shelf owns it. */
export const SHOT_STAYS =
  "The screenshot stays where it was added. Retry saves it there.";

/** A drop of a drag of the card's screenshot that reached main after the card moved on, while the shelf shows it in a place an add made. */
export const SHOT_ON_SHELF =
  "The screenshot is already on the shelf, so nothing was added.";

/** A drop on an item while the card's composer holds words: an attachment keeps no caption, and the card would go over them. */
export const SHOT_WORDS_STAY =
  "The screenshot wasn’t attached: in an item it keeps no caption or details. Add to Shelf keeps them with it.";

/** A drop of a drag of the card's screenshot that came after Add a Note moved the screenshot to Quick Capture. */
export const SHOT_IN_CAPTURE =
  "The screenshot is in Quick Capture now. Save it there.";

/** A press of an add while the shelf shows the screenshot nowhere, but it can still come back where the user took it off without their Undo: a new place now could end beside the old one, which Discard changes brings back. */
export const SHOT_REMOVAL_UNSAVED =
  "The shelf hasn’t saved the screenshot’s removal yet. Add it again once it has.";

/** A screenshot the card shows, held in memory: the file may be moved or deleted meanwhile. */
export interface Shot {
  /** Changes with every screenshot; the card's actions name it, so they never reach a newer one. */
  readonly seq: number;
  readonly png: Uint8Array;
  readonly widthPx: number;
  readonly heightPx: number;
}

/** One drag of the card's screenshot: the screenshot it hands out, and its drop, which keeps naming that screenshot after the card moves on. */
export interface ShotDrag<S extends Shot> {
  readonly shot: S;
  readonly drop: ShotDrop;
}

/**
 * What a drag's drop does, with the picture the drop brought back. It holds
 * no picture of its own, so a drop that may never come keeps nothing large
 * alive.
 */
export interface ShotDrop {
  /** Dropped on an item: attached to it, or Retry for its attachment there. Refused while the card's composer holds words, whenever they were typed. */
  readonly onItem: (id: ItemId, png: Uint8Array) => Promise<ItemId | null>;
  /** Dropped on the shelf off any item: Add to Shelf, with the caption the composer holds as the drop lands. The row it already is keeps the caption it has. */
  readonly onShelf: (png: Uint8Array) => Promise<ItemId | null>;
  /** The shelf shows the screenshot in a place an add made, and the disk holds it there. */
  readonly placed: () => boolean;
}

/** What the card shows of its screenshot and its save; the composer beside it adds the sections and keys. */
export type ShotView = Omit<
  ScreenshotView,
  "activeSectionId" | "sections" | "shortcuts"
>;

/** The composer's words, details and section, which go with the screenshot when it becomes an item of its own. */
export interface ShotCaption {
  readonly note?: string;
  /** Due, next steps and a description, added to the new item once. */
  readonly details?: CaptureDetails;
  readonly sectionId?: SectionId;
  /** Where the screenshot was taken, saved as the new item's source; none once its chip was removed. */
  readonly context?: ItemContext | null;
}

/** The card window, as the save path drives it. */
export interface ShotCard {
  readonly show: (view: ShotView) => void;
  /** `returnFocus` false when the user goes on in another window. */
  readonly hide: (options?: { readonly returnFocus?: boolean }) => void;
  /** Stops its time while it shows a save, running or failed with its Retry (`on`), and gives it its time again once it shows none. */
  readonly holdForSave: (on: boolean) => void;
  readonly isVisible: () => boolean;
  readonly view: () => ShotView | null;
  readonly update: (change: Pick<ScreenshotView, "save">) => void;
}

export interface ShotSavesDeps<S extends Shot> {
  readonly card: ShotCard;
  readonly item: (id: ItemId) => ShelfItem | undefined;
  /** Writes the screenshot's picture, a PNG, into the data folder, for a place still to be made, and returns its file's name there. Throws when it can't be written. */
  readonly writePicture: (png: Uint8Array) => Promise<string>;
  readonly doc: () => ShelfDoc;
  readonly apply: (op: ShelfOp) => void;
  /** A picture file written for a place that was then not made: it goes. */
  readonly dropPicture: (file: string) => void;
  /** The scale of the display the pointer is on now. A picture keeps the one read when its add was pressed, before its file is written. */
  readonly scale: () => number;
  /** Makes the screenshot, with its picture file written, an item with the caption's words, in its section or the one new items go to, and says which item and which of its pictures it is; null when the shelf refuses it. Awaits nothing, so what the card read of the shelf just before still holds. */
  readonly addItem: (
    image: ShelfImage,
    caption: ShotCaption
  ) => ShotPlace | null;
  /** Attaches the screenshot, with its picture file written, to an item, and deletes the file when the item doesn't take it. Awaits nothing, as `addItem`. */
  readonly attach: (image: ShelfImage, id: ItemId) => AttachResult;
  /** The write of every change so far, however long the disk takes: how it ended. The card's wait for it has a limit, the write has none. */
  readonly persisted: () => Promise<WriteResult>;
  /** Runs `run` after `ms`, unless the function it returns is called first. */
  readonly setTimer: (run: () => void, ms: number) => () => void;
  /** The item as the disk holds it; undefined while no write of it has landed. */
  readonly stored: (id: ItemId) => ShelfItem | undefined;
  /** Every version of the item that can be on the disk, or back on the shelf, without the user's Undo. */
  readonly comesBack: (id: ItemId) => readonly ShelfItem[];
  /** Tells the card each time a write starts and each time one ends, whoever started it: `stored` can read differently once one ends. */
  readonly onWrite: (listener: () => void) => () => void;
  /** Why the shelf's last write of this item was refused; null when none was, or one has landed since. */
  readonly refusal: (id: ItemId) => string | null;
  /** A write the card's own save didn't wait out landed its screenshot where it was: the card went, and the user hears where it is. */
  readonly saved: (to: ShotSaveTo, id: ItemId) => void;
  readonly notify: (message: string, tone: "failed") => void;
  readonly imageUrl: (shot: S) => string;
}

/** The screenshot on the shelf: the item that holds it, and its picture there. */
export interface ShotPlace {
  readonly item: ItemId;
  readonly attachment: AttachmentId;
}

/**
 * Where an add put the card's screenshot on the shelf: the item Add to Shelf
 * made of it, or the item a drop attached it to. From then on the shelf
 * owns it, with its own Retry, Delete, Discard changes and Undo. Whether it
 * is still there, and saved, the card reads from the shelf each time.
 */
type Placement =
  | (ShotPlace & {
      readonly to: "shelf";
      /** The row as the card made it or last captioned it: the shelf never changes one in place, so a row that is not this one was changed there. */
      readonly as: ShelfItem;
    })
  | (ShotPlace & { readonly to: "item" });

/** A place the shelf shows the screenshot in now, and the item that holds it there. */
interface Shown {
  readonly at: Placement;
  readonly holder: ShelfItem;
}

/**
 * Whether the disk holds the screenshot's row with the caption and section
 * the shelf shows. A Retry gives its row both, and an earlier write that
 * lands meanwhile holds the row without them. Anything else changed on the
 * row since is the shelf's own to save.
 */
const captioned = (kept: ShelfItem, shown: ShelfItem): boolean =>
  kept.text === shown.text && kept.sectionId === shown.sectionId;

/** A screenshot's save, from the card's first add to the last drop of a drag of it. Its picture is the card's, or the drop's. */
interface Held {
  readonly heightPx: number;
  readonly widthPx: number;
  /** Every place an add put it, newest first. None is forgotten: the user's Undo can bring any of them back. */
  places: readonly Placement[];
  /** The words and section the composer holds now: the card tells them with every change, and again with a press of Add to Shelf and as a drag starts. Only the card has them until an add takes them. A drop can come long after its drag: it takes these, never the ones its drag started with. */
  caption: ShotCaption;
  /** The add a save of it runs for: a second click waits for it. */
  saving: ShotSaveTo | null;
  /** How its last save failed, and whether Add to Shelf reads Retry for it; null before one failed, and while one runs. A failed drop's retry is another drag. */
  failed: { readonly message: string; readonly to: "shelf" | null } | null;
  /** The write the last save waited for, until it ends: so long that save's own words stand, then the shelf's. */
  write: Promise<WriteResult> | null;
  /** Add a Note moved it to Quick Capture, which saves it: a drop of an earlier drag adds nothing. */
  moved?: true;
}

interface Unplaced {
  readonly ok: false;
  readonly message: string;
  readonly stays: true;
}

type Placed =
  | { readonly ok: true }
  /** Nothing was placed: by the time the picture file was written, the user's Undo had the screenshot back on the shelf, or it could come back without one. */
  | Unplaced
  | { readonly ok: false; readonly message: string };

const twoDigits = (value: number): string => String(value).padStart(2, "0");

/**
 * What the card calls the item the shelf shows its screenshot on, under its
 * only Retry: its words, else its name (`entryName`). A name that only says
 * how it came takes the time it came too ("Screenshot 14:02").
 */
export const cardLabel = (item: ShelfItem): string => {
  const name = entryName(item);
  const kind = ENTRY_KIND[item.via];

  if (hasWords(item) || name !== kind) {
    return name;
  }

  const at = new Date(item.createdAt);

  return `${kind} ${twoDigits(at.getHours())}:${twoDigits(at.getMinutes())}`;
};

const excerpt = (text: string): string => {
  const line = text.replaceAll(/\s+/gu, " ").trim();

  return line.length > CARD_LABEL
    ? `${line.slice(0, CARD_LABEL - 1).trimEnd()}…`
    : line;
};

/**
 * The screenshot card's save path: Add to Shelf, a drop on an item, and their Retry.
 * From the moment a save starts the card's time stops and its button reads
 * Saving…; the card goes once the disk holds the screenshot. When the save
 * fails the card stays, says why, and offers Retry. Everything is tied to
 * the card's screenshot: an older save never marks a newer card.
 */
export const createShotSaves = <S extends Shot>(deps: ShotSavesDeps<S>) => {
  const { card } = deps;
  /** The screenshot the card shows, and its save. */
  let held: { readonly now: Held; readonly shot: S } | null = null;

  /** The save is the card's: the card shows its screenshot. */
  const isCard = (now: Held): boolean => held?.now === now;

  /**
   * Where the shelf shows the screenshot now: the newest place an add made
   * that is still there, or that the user's Undo brought back. Null before
   * an add placed it, and while the user has it off every one of them.
   */
  const shown = (now: Held): Shown | null => {
    for (const at of now.places) {
      const holder = deps.item(at.item);

      if (
        holder !== undefined &&
        attachmentIn(holder, at.attachment) !== null
      ) {
        return { at, holder };
      }
    }

    return null;
  };

  /** A write landed the screenshot where it is: its attachment, or its row with the caption and section the shelf shows. */
  const landed = ({ at, holder }: Shown): boolean => {
    const stored = deps.stored(at.item);

    return (
      stored !== undefined &&
      attachmentIn(stored, at.attachment) !== null &&
      (at.to === "item" || captioned(stored, holder))
    );
  };

  /** The composer holds words or details, as the card last told them: neither goes with an attachment. */
  const worded = (now: Held): boolean =>
    (now.caption.note ?? "").trim() !== "" ||
    (now.caption.details !== undefined && hasDetails(now.caption.details));

  /**
   * A write landed the screenshot on an item while the composer holds words.
   * An attachment keeps no caption, and the card would go with the only copy
   * of them: it stays, and says the screenshot is saved.
   */
  const wordsLeft = (now: Held, on: Shown): boolean =>
    on.at.to === "item" && worded(now) && now.saving === null && landed(on);

  /**
   * A place an add made can still hold the screenshot without the user's
   * Undo. Asked while the shelf shows it nowhere: the user took it off, and
   * the shelf doesn't hold that for good yet.
   */
  const kept = (now: Held): boolean =>
    now.places.some((at) =>
      deps
        .comesBack(at.item)
        .some((item) => attachmentIn(item, at.attachment) !== null)
    );

  /**
   * Why no new place may be made for the screenshot now: the shelf shows it,
   * or it can still come back where the user took it off. Null when one may.
   */
  const elsewhere = (now: Held): string | null => {
    if (shown(now) !== null) {
      return SHOT_STAYS;
    }

    return kept(now) ? SHOT_REMOVAL_UNSAVED : null;
  };

  /**
   * The screenshot as the shelf keeps a picture, its file written for a
   * place still to be made. While the file is written the user's Undo can
   * bring the screenshot back, and a write can start that holds it there:
   * then nothing is placed, the file is gone again, and the user hears why.
   * The caller awaits nothing between this and placing.
   */
  const pictureFor = async (
    now: Held,
    png: Uint8Array
  ): Promise<ShelfImage | Unplaced> => {
    // Read at the press: the pointer can be on a display with another scale by the time the file is written.
    const pixelsPerDip = deps.scale();
    const file = await deps.writePicture(png);
    const message = elsewhere(now);

    if (message === null) {
      return {
        file,
        heightPx: now.heightPx,
        pixelsPerDip,
        widthPx: now.widthPx,
      };
    }

    deps.dropPicture(file);

    return { message, ok: false, stays: true };
  };

  /**
   * The write that holds the screenshot where the shelf shows it, or the
   * first one refused on the way. A write that read the shelf while the user
   * had the screenshot off it lands without it; their Undo since is a later
   * change, and the write of that is the one that counts.
   */
  const holding = async (now: Held): Promise<WriteResult> => {
    for (;;) {
      // oxlint-disable-next-line no-await-in-loop -- each write follows the user's last change.
      const ended = await deps.persisted();
      const on = shown(now);

      if (!ended.ok || on === null || landed(on)) {
        return ended;
      }
    }
  };

  /**
   * What the card says and offers, from where the shelf shows the screenshot
   * now. On the shelf, the screenshot is the shelf's: Retry for that place is
   * the only add, and the reason is the shelf's own once the write the card
   * waited for has ended. Off the shelf, Add to Shelf stands, and reads
   * Retry when it was Add to Shelf that failed.
   */
  const look = (now: Held, on: Shown | null): Pick<ScreenshotView, "save"> => {
    if (on !== null) {
      const { at, holder } = on;

      if (wordsLeft(now, on)) {
        // What failed before is over: off the item again, the card offers Add to Shelf as new.
        now.failed = null;

        return {
          save: {
            placed: {
              id: at.item,
              label: excerpt(cardLabel(holder)),
              to: "item",
            },
            state: "saved",
          },
        };
      }

      const placed: ShotPlaced =
        at.to === "shelf"
          ? { to: "shelf" }
          : { id: at.item, label: excerpt(cardLabel(holder)), to: "item" };

      const refusal =
        now.saving === null && now.write === null
          ? deps.refusal(at.item)
          : null;

      // Keep the shelf's newer Retry reason even if the user takes the screenshot off its place.
      if (refusal !== null && now.failed !== null) {
        now.failed = { ...now.failed, message: refusal };
      }

      const message =
        now.saving === null ? (refusal ?? now.failed?.message ?? null) : null;

      return {
        // No one said why it isn't saved: a write of it is still on its way.
        save:
          message === null
            ? { placed, state: "saving" }
            : { message, placed, state: "failed" },
      };
    }

    if (now.saving !== null) {
      return { save: { placed: null, state: "saving" } };
    }

    if (now.failed === null) {
      return { save: { state: "idle" } };
    }

    const { message, to } = now.failed;

    return { save: { message, placed: null, state: "failed", to } };
  };

  /**
   * The card as the shelf and the disk stand now: it goes once a write landed
   * its screenshot, unless its composer holds words that would go with it,
   * and else shows what `look` reads, with its time stopped while that is a
   * save.
   */
  const retarget = (): void => {
    const view = card.view();
    const now = held?.now;

    if (view === null || now === undefined) {
      return;
    }

    const on = shown(now);

    // Another write did the card's save: the card goes as after its own. While the card's own save runs, that save says how it went.
    if (
      now.saving === null &&
      on !== null &&
      landed(on) &&
      !wordsLeft(now, on)
    ) {
      held = null;
      card.hide();
      deps.saved(on.at.to, on.at.item);

      return;
    }

    const next = look(now, on);

    // The card stays while it shows a save, however slow the disk, and has its time whenever it shows none.
    card.holdForSave(next.save.state !== "idle");

    if (!isDeepStrictEqual(next.save, view.save)) {
      card.update(next);
    }
  };

  /**
   * Retry for the screenshot's own row gives it the caption the card holds
   * at the press: the words and the section the user changed in the card
   * since. Only a row still as the card made it: one changed on the shelf
   * keeps what the user did there.
   */
  const recaption = (now: Held, at: Placement, caption: ShotCaption): void => {
    if (at.to !== "shelf" || deps.item(at.item) !== at.as) {
      return;
    }

    const text = (caption.note ?? "").trim().slice(0, TEXT_MAX);

    if (at.as.text !== text) {
      deps.apply({ id: at.item, text, type: "editText" });
    }

    deps.apply({
      id: at.item,
      sectionId: resolveSectionId(deps.doc(), caption.sectionId),
      type: "moveItem",
    });

    const row = deps.item(at.item);

    if (row !== undefined && row !== at.as) {
      now.places = now.places.map((each) =>
        each === at ? { ...at, as: row } : each
      );
    }
  };

  // Whichever write lands the screenshot, the card goes at once.
  deps.onWrite(retarget);

  /** The card's screenshot and its save, when it is still the newest; null for an older card's request. */
  const current = (seq: number) =>
    held !== null && held.shot.seq === seq ? held : null;

  /**
   * The screenshot when a press or a drop may save it to `to`, with its place
   * on the shelf if it has one: no save of it runs (a second click waits for
   * the first), and the shelf shows it nowhere else. Where it is, it stays,
   * and the user hears why. Off the shelf, it is added anew only once nothing
   * but the user's Undo brings it back.
   */
  const ready = (
    now: Held | null,
    to: ShotSaveTo
  ): { readonly now: Held; readonly at: Placement | null } | null => {
    if (now === null || now.saving !== null) {
      return null;
    }

    const at = shown(now)?.at ?? null;

    if (at !== null && at.to !== to) {
      deps.notify(SHOT_STAYS, "failed");

      return null;
    }

    if (at === null && kept(now)) {
      deps.notify(SHOT_REMOVAL_UNSAVED, "failed");

      return null;
    }

    return { at, now };
  };

  /**
   * The write a failed save waited for ends, at once or after the save gave
   * up waiting: from then on the shelf says how the screenshot stands, saved
   * or refused, and why.
   */
  const follow = async (now: Held): Promise<void> => {
    const { write } = now;

    if (write === null) {
      return;
    }

    const ended = await reportSaveError(async () => await write);

    if (now.write === write) {
      now.write = null;

      // The save gave up waiting and said so; the write has now said why. That reason stands wherever the screenshot is, on the shelf or off it.
      if (!ended.ok && now.failed !== null) {
        now.failed = { ...now.failed, message: ended.message };
      }

      if (isCard(now)) {
        retarget();
      }
    }
  };

  const save = async (
    now: Held,
    to: ShotSaveTo,
    place: () => Promise<Placed>
  ): Promise<ShotPlace | null> => {
    now.saving = to;
    now.failed = null;
    now.write = null;

    // A throw on the way, showing Saving… included, ends this save as failed, so the next press isn't taken for a second click.
    const written = await reportSaveError(async () => {
      retarget();

      const result = await place();

      if (!result.ok) {
        return result;
      }

      // The shelf holds it now: the card shows no other add while it is written.
      retarget();
      now.write = holding(now);

      return await withinWait(now.write, deps.setTimer);
    });

    now.saving = null;

    // Only the card that started this save says how it went; a newer card, or none, leaves it to a notice.
    const mine = isCard(now) && card.isVisible();

    if (written.ok) {
      now.write = null;

      const on = shown(now);

      // The write landed, and the user had taken the screenshot off the shelf by then: nothing was added, and the card offers its adds again.
      if (on === null) {
        if (mine) {
          retarget();
        }

        return null;
      }

      if (mine && wordsLeft(now, on)) {
        retarget();

        return null;
      }

      if (isCard(now)) {
        held = null;
        card.hide();
      }

      // Their Undo brought back a place the other add made, and the write landed it there: the notice names that place, not this press's.
      if (on.at.to !== to) {
        deps.saved(on.at.to, on.at.item);

        return null;
      }

      return { attachment: on.at.attachment, item: on.at.item };
    }

    // Nothing failed and nothing was placed: the screenshot is where the user's Undo put it back, and the card says how it stands there; or it is off the shelf with its removal not saved yet, and the card has its time again.
    if ("stays" in written) {
      deps.notify(written.message, "failed");
      retarget();

      return null;
    }

    if (!mine) {
      deps.notify(written.message, "failed");

      return null;
    }

    now.failed = { message: written.message, to: to === "shelf" ? to : null };
    retarget();
    void follow(now);

    return null;
  };

  /**
   * The screenshot attached to `id`, or Retry for its attachment there. A drop
   * names its item itself; the only Retry names the item the shelf showed it
   * on, and is refused once the shelf shows it on none or another, so a late
   * press never puts it somewhere the user didn't see.
   */
  const toItem = async (
    state: Held | null,
    id: ItemId,
    dropped: boolean,
    png: Uint8Array
  ): Promise<ShotPlace | null> => {
    const start = ready(state, "item");

    if (start === null) {
      return null;
    }

    const { at, now } = start;
    const named = at?.item ?? (dropped ? id : null);

    if (named !== id) {
      deps.notify(
        dropped ? SHOT_STAYS : missedNotice(named, deps.item(id) !== undefined),
        "failed"
      );

      return null;
    }

    return await save(now, "item", async () => {
      // Its attachment is on the item: Retry saves it there, and never attaches a second.
      if (at !== null) {
        return { ok: true };
      }

      const image = await pictureFor(now, png);

      if ("stays" in image) {
        return image;
      }

      const result = deps.attach(image, id);
      const first = result.attached.at(0);

      const tile =
        first === undefined ? null : attachmentIn(deps.item(id), first);

      if (tile === null) {
        return {
          message: result.message ?? "The screenshot couldn’t be attached.",
          ok: false,
        };
      }

      now.places = [
        { attachment: tile.id, item: id, to: "item" },
        ...now.places,
      ];

      return { ok: true };
    });
  };

  /**
   * The screenshot as a new item with the composer's caption, or Retry for
   * the row it already is. Only a press of Add to Shelf gives that row the
   * caption held then: a drop saves the row as it is.
   */
  const toShelf = async (
    state: Held | null,
    png: Uint8Array,
    by: "press" | "drop"
  ): Promise<ShotPlace | null> => {
    const start = ready(state, "shelf");

    if (start === null) {
      return null;
    }

    const { at, now } = start;

    return await save(now, "shelf", async () => {
      // Its row is on the shelf: Retry saves that row, and never makes a second.
      if (at !== null) {
        if (by === "press") {
          recaption(now, at, now.caption);
        }

        return { ok: true };
      }

      const image = await pictureFor(now, png);

      if ("stays" in image) {
        return image;
      }

      const added = deps.addItem(image, now.caption);

      // The details go on the new row once; Retry for that row then finds it made, and adds none again.
      if (added !== null && now.caption.details !== undefined) {
        for (const op of detailOps(
          added.item,
          now.caption.details,
          randomUUID
        )) {
          deps.apply(op);
        }
      }

      const row = added === null ? undefined : deps.item(added.item);

      if (added === null || row === undefined) {
        deps.dropPicture(image.file);

        return {
          message: "The shelf couldn’t take the screenshot.",
          ok: false,
        };
      }

      now.places = [{ ...added, as: row, to: "shelf" }, ...now.places];

      return { ok: true };
    });
  };

  /**
   * The drop of a drag of the screenshot. It can reach main after the card
   * moved on: the screenshot then gets a place when it has none, and keeps
   * the one it has, which the user hears.
   */
  const dropOf = (now: Held): ShotDrop => {
    const dropped = (): Held | null => {
      if (now.moved === true) {
        deps.notify(SHOT_IN_CAPTURE, "failed");

        return null;
      }

      if (!isCard(now) && shown(now) !== null) {
        deps.notify(SHOT_ON_SHELF, "failed");

        return null;
      }

      return now;
    };

    return {
      onItem: async (id, png) => {
        // The card would go once the attachment is saved, and its composer's words with it.
        if (isCard(now) && worded(now)) {
          deps.notify(SHOT_WORDS_STAY, "failed");

          return null;
        }

        const placed = await toItem(dropped(), id, true, png);

        return placed?.item ?? null;
      },
      onShelf: async (png) => {
        const placed = await toShelf(dropped(), png, "drop");

        return placed?.item ?? null;
      },
      placed: () => {
        const on = shown(now);

        return on !== null && landed(on);
      },
    };
  };

  return {
    /** Add to Shelf: the screenshot as a new item with the composer's caption, or Retry for the row it already is, with the caption held then. Null for an older card's press: its screenshot is gone. */
    addToShelf: async (
      seq: number,
      caption: ShotCaption = {}
    ): Promise<ShotPlace | null> => {
      const on = current(seq);

      if (on === null) {
        return null;
      }

      on.now.caption = caption;

      return await toShelf(on.now, on.shot.png, "press");
    },

    /**
     * Add a Note, or typing on the card: the screenshot leaves the card for Quick Capture while the
     * shelf holds it nowhere, and the card goes. On the shelf already, it stays, and names the item
     * to write on instead. Null while a save of it runs, or a place it had can still come back.
     */
    toCapture: (
      seq: number
    ):
      | { readonly kind: "moved"; readonly shot: S }
      | { readonly kind: "placed"; readonly item: ItemId }
      | null => {
      const on = current(seq);

      if (on === null || on.now.saving !== null) {
        return null;
      }

      const place = shown(on.now);

      if (place !== null) {
        return { item: place.at.item, kind: "placed" };
      }

      if (on.now.places.length > 0) {
        return null;
      }

      on.now.moved = true;
      held = null;
      card.hide({ returnFocus: false });

      return { kind: "moved", shot: on.shot };
    },

    /** The card's only Retry adding to “…”: only while the shelf shows the screenshot on `id`. */
    addToItem: async (seq: number, id: ItemId): Promise<ItemId | null> => {
      const on = current(seq);

      const placed =
        on === null ? null : await toItem(on.now, id, false, on.shot.png);

      return placed?.item ?? null;
    },

    /** The card's screenshot, while it is the newest. */
    current: (seq: number): S | null => current(seq)?.shot ?? null,

    /** A drag of the card's screenshot, while it is the newest, with the caption the composer held as it started; null for an older card's. */
    drag: (seq: number, caption: ShotCaption = {}): ShotDrag<S> | null => {
      const on = current(seq);

      if (on === null) {
        return null;
      }

      on.now.caption = caption;

      return { drop: dropOf(on.now), shot: on.shot };
    },

    /** The composer's words and section as they stand now: the card tells them as they change, and goes once it holds none that a saved screenshot left behind. */
    draft: (seq: number, caption: ShotCaption): void => {
      const on = current(seq);

      if (on !== null) {
        on.now.caption = caption;
        retarget();
      }
    },

    /** The card is done with its screenshot (copied, saved elsewhere, dismissed, or left for another window): it goes. */
    done: (shot: S, options?: { readonly returnFocus?: boolean }): void => {
      if (held?.shot === shot) {
        held = null;
        card.hide(options);
      }
    },

    retarget,

    /** A new screenshot: the card shows it, and the last one is forgotten. */
    show: (shot: S): void => {
      const now: Held = {
        caption: {},
        failed: null,
        heightPx: shot.heightPx,
        places: [],
        saving: null,
        widthPx: shot.widthPx,
        write: null,
      };

      held = { now, shot };
      card.show({
        heightPx: shot.heightPx,
        imageUrl: deps.imageUrl(shot),
        seq: shot.seq,
        widthPx: shot.widthPx,
        ...look(now, null),
      });
    },

    /** The newest screenshot, for the token its card's picture names. */
    shot: (): S | null => held?.shot ?? null,
  };
};
