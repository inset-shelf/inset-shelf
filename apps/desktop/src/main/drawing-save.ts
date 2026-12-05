import { once } from "node:events";

import type {
  ActionResult,
  CopyResult,
  DrawingOnShelf,
} from "@shared/contracts";
import { parseSceneFile, sceneFileText } from "@shared/drawing-scene";
import type { StrokeMark } from "@shared/drawing-scene";
import { attachmentIn } from "@shared/entry";
import { ATTACHMENTS_MAX, clampPins } from "@shared/shelf";
import type {
  AttachedImage,
  AttachmentId,
  DrawingScene,
  ItemId,
  Picture,
  Pin,
  ShelfImage,
  ShelfItem,
} from "@shared/shelf";

import type { CopyCommands } from "./copy-commands";
import { reportSaveError } from "./save-error";
import type { ShelfController } from "./shelf-controller";
import type { ShelfStore, WriteResult } from "./shelf-store";

/** The page's PNG, read: its size and the bytes to keep. */
export interface DrawingPicture {
  readonly widthPx: number;
  readonly heightPx: number;
  readonly png: Uint8Array;
}

/** What the drawing page sends when it saves. */
export interface DrawingSaveInput {
  readonly copy: boolean;
  /** Retry in a held quit asked for it: Cancel or Quit without saving stops it. */
  readonly forQuit: boolean;
  /** Null when only the pins changed, or no mark is left: the picture the window opened on stays. */
  readonly png: Uint8Array | null;
  /** The marks drawn into `png`, in its DIP: kept beside it, so Annotate can open them again to edit. */
  readonly marks: readonly StrokeMark[];
  readonly pins: readonly Pin[];
}

/** What the drawing window's marks go to. */
export type DrawingTarget =
  /** New Drawing: a new item. */
  | { readonly kind: "new" }
  /** New Drawing in an item's details: a new attachment of that item. */
  | { readonly kind: "newAttachment"; readonly id: ItemId }
  /**
   * Annotate on an item's picture. `row`: opened from the row, on the
   * entry's own picture (⌘O, its picture, Annotate in its menu), so a save
   * brings the row into view; a tile in details opens without it.
   * `screenshot`: the screenshot card's, made as its Annotate opened.
   */
  | {
      readonly kind: "attachment";
      readonly id: ItemId;
      readonly attachmentId: AttachmentId;
      readonly row?: true;
      readonly screenshot?: true;
    };

/** The picture marks a save already put on the shelf. */
interface Placed {
  readonly id: ItemId;
  readonly attachmentId: AttachmentId;
}

export const sameTarget = (a: DrawingTarget, b: DrawingTarget): boolean =>
  a.kind === b.kind &&
  (a.kind === "new" || ("id" in b && a.id === b.id)) &&
  (a.kind !== "attachment" ||
    (b.kind === "attachment" && a.attachmentId === b.attachmentId));

/** What Annotate opens a picture on: the picture under its marks, read, and the marks a save kept. */
export interface DrawingOpening {
  /** Null for a drawing made on a blank page: it opens blank, its marks on it. */
  readonly picture: ShelfImage | null;
  readonly bytes: Uint8Array | null;
  readonly marks: readonly StrokeMark[];
}

export interface DrawingSaveDeps {
  readonly controller: Pick<
    ShelfController,
    "apply" | "item" | "persisted" | "snapshot"
  >;
  readonly store: Pick<
    ShelfStore,
    "attachmentPath" | "deleteAttachment" | "writeAttachment"
  >;
  /** Reads an attachment's bytes; null when it can't. */
  readonly readFile: (file: string) => Promise<Uint8Array | null>;
  /** The page's PNG as a picture; null when it isn't one. */
  readonly decode: (png: Uint8Array) => DrawingPicture | null;
  readonly copies: Pick<
    CopyCommands,
    "copy" | "copyOwnPicture" | "copyPicture"
  >;
  readonly newAttachmentId: () => AttachmentId;
  readonly now: () => Date;
  /** Says something the user didn't ask for happened to the marks. */
  readonly notify: (message: string) => void;
  /** Hides the drawing window: its marks are on the shelf. */
  readonly close: () => void;
  /** A save the page asked for has ended, saved or not. */
  readonly ended: () => void;
  /** The item the marks went to: the e2e log and the shelf's selection. */
  readonly added: (id: ItemId, via: "annotation" | "drawing") => void;
  /** The shelf selects an item and brings it into view, as after a capture, which also leaves details. */
  readonly focus: (id: ItemId) => void;
  /** The screenshot card's item, once its Annotate's Save closes it: the shelf says where the screenshot went, and open details stay. */
  readonly shotSaved: (id: ItemId) => void;
  /** The screenshot card's item, once its Annotate closes without a Save: a notice says where the screenshot went, the shelf shown or not. */
  readonly shotClosed: (id: ItemId) => void;
  /** After the user's own Save: the shelf shows the item, and says so when a copy failed or a copied drawing never reached the disk. */
  readonly show: (
    copied: CopyResult | null,
    saving: Promise<WriteResult> | null
  ) => void;
  /** Items Copy and Save checked off (Mark as done when copied): the shelf offers their Undo, the keyboard left where it is. */
  readonly checkedOff: (ids: readonly ItemId[]) => void;
  /** Copies dragged out earlier show the old picture and pins. */
  readonly clearStaging: (id: ItemId) => void;
}

/** Where the drawing window's marks stand, for a held quit. */
export interface DrawingSaveState {
  /** A save during the quit put them on the shelf, which still holds them as it put them, and they haven't changed since. */
  readonly onShelf: boolean;
  /** Why the last save failed, in the shared words; null after one that worked. */
  readonly error: string | null;
}

export interface DrawingSaves {
  /** Reads what Annotate opens a picture on; changes nothing, so the caller can check the window is still free once it has. */
  readonly opening: (picture: Picture) => Promise<DrawingOpening>;
  /** The window opens on a picture, with what was read for it, or on a blank page; a screenshot card's Annotate it replaces is announced. */
  readonly open: (target: DrawingTarget, opening?: DrawingOpening) => void;
  /** The window has hidden, after Save, Cancel or its close button. */
  readonly hidden: () => void;
  /** The picture the window opened on, to draw the marks into; the same bytes however often it saves. */
  readonly image: () => Promise<Uint8Array | null>;
  /** The page's Save, Copy and Save, or Retry in a held quit (`forQuit`). */
  readonly save: (input: DrawingSaveInput) => Promise<ActionResult>;
  /** Retry in a held quit is about to ask the page to save; Cancel or Quit without saving aborts `stop`. */
  readonly forQuit: (stop: AbortSignal) => void;
  /** The page's marks changed. */
  readonly changed: () => void;
  readonly state: () => DrawingSaveState;
  /** What the shelf holds of the marks, for the close confirm. */
  readonly kept: () => DrawingOnShelf;
  /** What the marks go to: where a held quit's save put them, else what the window opened as. */
  readonly target: () => DrawingTarget;
}

/** A save's new picture for the item, and the marks drawn into it (none to keep: undefined). */
interface Drawn {
  readonly image: ShelfImage;
  readonly scene: DrawingScene | undefined;
}

/** Where a save put the marks, and the shelf's revision that holds them. */
interface Put {
  readonly placed: Placed;
  readonly rev: number;
  readonly via: "annotation" | "drawing";
  /** A new drawing: the user's own picture, copied even when the shelf can't save it. */
  readonly own: boolean;
  /** The picture is the entry's own, on its row, or one of the tiles in its details. */
  readonly lands: "row" | "tile";
  /** The screenshot card's picture, which main announces. */
  readonly shot: boolean;
}

/** Where a save's marks go now, read from the shelf. */
type Destination =
  | { readonly kind: "newItem"; readonly full: boolean }
  | { readonly kind: "attach"; readonly item: ShelfItem }
  | {
      readonly kind: "attachment";
      readonly item: ShelfItem;
      readonly attachment: AttachedImage;
    }
  | { readonly kind: "gone"; readonly message: string };

const DRAWING_NAME = "Drawing";

const FELL_BACK = `The item already holds ${ATTACHMENTS_MAX} attachments, so the drawing was saved as its own item.`;

/** A drawing exported at twice its size, so it stays sharp on Retina displays. */
export const DRAWING_PIXELS_PER_DIP = 2;

const STOPPED = Symbol("stopped");

/** Resolves once `stop` is aborted; never otherwise. */
const whenStopped = async (stop: AbortSignal): Promise<typeof STOPPED> => {
  if (!stop.aborted) {
    await once(stop, "abort");
  }

  return STOPPED;
};

/** The picture an item holds under this id, if it is a picture. */
const attachedImage = (
  item: ShelfItem | undefined,
  attachmentId: AttachmentId
): AttachedImage | undefined => {
  const attachment = attachmentIn(item, attachmentId);

  return attachment?.kind === "image" ? attachment : undefined;
};

/** The picture the marks were drawn on, when they go to one that exists. */
const pictureOf = (to: Destination): ShelfImage | null =>
  to.kind === "attachment" ? to.attachment.image : null;

/**
 * The drawing window's saves. The user's own Save puts the marks on the
 * shelf and closes the window. A save during a held quit keeps the window
 * open, with its marks, until shelf.json holds them, and Cancel stops it
 * at any point (Round 8). Its next save replaces the item it made, so a
 * Retry never adds the drawing twice.
 */
export const createDrawingSaves = (deps: DrawingSaveDeps): DrawingSaves => {
  // What the window opened as.
  let opened: DrawingTarget = { kind: "new" };
  // Where a held quit's save put the marks: the next save replaces them there, so a Retry never adds them twice.
  let made: Placed | null = null;
  let base: Promise<Uint8Array | null> = Promise.resolve(null);
  // The picture the window opened on, which the page shows under its marks; null for a blank page.
  let openedPicture: ShelfImage | null = null;
  let quitStop: AbortSignal | null = null;
  // The screenshot card's item while its Annotate is open: closed without a Save, the window's hide still announces it.
  let unannounced: ItemId | null = null;
  // The item as a held quit's save left it: the marks count as on the shelf only while the shelf still holds exactly that.
  let applied: ShelfItem | null = null;
  let error: string | null = null;

  /** A new drawing, not an annotation: the user's own picture. */
  const own = (): boolean =>
    opened.kind === "new" || opened.kind === "newAttachment";

  /** A picture attached to an item, as the shelf holds it now; gone when either is. */
  const attachmentDestination = (
    id: ItemId,
    attachmentId: AttachmentId
  ): Destination => {
    const item = deps.controller.item(id);
    const attachment = attachedImage(item, attachmentId);

    return item === undefined || attachment === undefined
      ? { kind: "gone", message: "This picture is no longer on the shelf." }
      : { attachment, item, kind: "attachment" };
  };

  /** The picture a held quit's save put the marks on, while the shelf still holds it. */
  const madeDestination = (): Destination | null => {
    const back =
      made === null ? null : attachmentDestination(made.id, made.attachmentId);

    return back?.kind === "attachment" ? back : null;
  };

  /** Where the marks go now: what the window opened as, or where a held quit's save put them. */
  const destination = (): Destination => {
    switch (opened.kind) {
      case "new": {
        return madeDestination() ?? { full: false, kind: "newItem" };
      }

      case "attachment": {
        return attachmentDestination(opened.id, opened.attachmentId);
      }

      case "newAttachment": {
        const item = deps.controller.item(opened.id);

        if (item === undefined) {
          return {
            kind: "gone",
            message: "This item is no longer on the shelf.",
          };
        }

        // A held quit's save put it on this item, or on an item of its own while this one was full: the next save replaces it there.
        const back = madeDestination();

        if (back !== null) {
          return back;
        }

        return item.attachments.length >= ATTACHMENTS_MAX
          ? { full: true, kind: "newItem" }
          : { item, kind: "attach" };
      }

      default: {
        return {
          kind: "gone",
          message: "This item is no longer on the shelf.",
        };
      }
    }
  };

  /**
   * Whether marks on an item's picture land on its row: the picture the row
   * opened, or a new drawing's item of its own. A picture details opened, or
   * a new drawing attached there, stays a tile in details.
   */
  const onRow = (item: ShelfItem): boolean => {
    if (opened.kind === "attachment") {
      return opened.row === true;
    }

    return opened.kind !== "newAttachment" || item.id !== opened.id;
  };

  const shot = (): boolean =>
    opened.kind === "attachment" && opened.screenshot === true;

  /** The new picture and its marks (or, with none, only the pins) where the marks go. */
  const place = (
    to: Destination,
    drawn: Drawn | null,
    pins: readonly Pin[]
  ): Put | ActionResult => {
    const via = own() ? "drawing" : "annotation";

    switch (to.kind) {
      case "gone": {
        return { message: to.message, ok: false };
      }

      case "attachment": {
        const { id } = to.item;
        const attachmentId = to.attachment.id;

        if (drawn !== null) {
          deps.controller.apply({
            attachmentId,
            id,
            image: drawn.image,
            scene: drawn.scene,
            type: "replaceAttachmentImage",
          });
        }

        deps.controller.apply({
          attachmentId,
          id,
          pins: [...pins],
          type: "setAttachmentPins",
        });
        deps.clearStaging(id);

        return {
          lands: onRow(to.item) ? "row" : "tile",
          own: own(),
          placed: { attachmentId, id },
          rev: deps.controller.snapshot().rev,
          shot: shot(),
          via,
        };
      }

      case "attach": {
        if (drawn === null) {
          return { message: "There is nothing to save.", ok: false };
        }

        const attachmentId = deps.newAttachmentId();
        const { id } = to.item;

        const fresh: AttachedImage = {
          addedAt: deps.now().toISOString(),
          id: attachmentId,
          image: drawn.image,
          kind: "image",
          name: DRAWING_NAME,
          pins: clampPins(pins, drawn.image),
        };

        deps.controller.apply({
          attachments: [
            drawn.scene === undefined
              ? fresh
              : { ...fresh, scene: drawn.scene },
          ],
          id,
          type: "attach",
        });

        return {
          lands: "tile",
          own: true,
          placed: { attachmentId, id },
          rev: deps.controller.snapshot().rev,
          shot: false,
          via: "drawing",
        };
      }

      case "newItem": {
        if (drawn === null) {
          return { message: "There is nothing to save.", ok: false };
        }

        const fresh: AttachedImage = {
          addedAt: deps.now().toISOString(),
          id: deps.newAttachmentId(),
          image: drawn.image,
          kind: "image",
          name: DRAWING_NAME,
          pins: [...pins],
        };

        const id = deps.controller.apply({
          attachments: [
            drawn.scene === undefined
              ? fresh
              : { ...fresh, scene: drawn.scene },
          ],
          context: null,
          type: "addAttached",
          via: "drawing",
        });

        if (id === null) {
          return { message: "The drawing could not be added.", ok: false };
        }

        if (to.full) {
          deps.notify(FELL_BACK);
        }

        return {
          lands: "row",
          own: true,
          placed: { attachmentId: fresh.id, id },
          rev: deps.controller.snapshot().rev,
          shot: false,
          via: "drawing",
        };
      }

      default: {
        return { message: "There is nothing to save.", ok: false };
      }
    }
  };

  /**
   * With only pins sent, the picture they sit on: none to change while the
   * destination still has the one the window opened on; that one again,
   * without marks, once a save drew marks into it that the page no longer
   * has. Its file is still there: the marks kept with it name it.
   */
  const unmarked = (picture: ShelfImage): Drawn | null =>
    openedPicture === null || picture.file === openedPicture.file
      ? null
      : { image: openedPicture, scene: undefined };

  /** An attachment's bytes; null when it can't be read. */
  const read = async (file: string): Promise<Uint8Array | null> => {
    const at = deps.store.attachmentPath(file);

    return at === null ? null : await deps.readFile(at);
  };

  /** Writes the picture and the marks drawn into it: the new picture. */
  const write = async (
    pixelsPerDip: number,
    picture: DrawingPicture,
    marks: readonly StrokeMark[]
  ): Promise<Drawn> => {
    const file = await deps.store.writeAttachment(picture.png);

    const kept =
      marks.length === 0
        ? null
        : await deps.store.writeAttachment(
            new TextEncoder().encode(sceneFileText(marks)),
            "json"
          );

    return {
      image: {
        file,
        heightPx: picture.heightPx,
        pixelsPerDip,
        widthPx: picture.widthPx,
      },
      scene: kept === null ? undefined : { base: openedPicture, file: kept },
    };
  };

  const forget = async (drawn: Drawn): Promise<void> => {
    await Promise.all(
      [drawn.image.file, drawn.scene?.file].flatMap((file) =>
        file === undefined ? [] : [deps.store.deleteAttachment(file)]
      )
    );
  };

  /** Puts the marks on the shelf; where, and the revision that holds them, or why not. */
  const apply = async (
    input: DrawingSaveInput,
    stop: AbortSignal | null
  ): Promise<Put | ActionResult> => {
    const to = destination();
    const picture = input.png === null ? null : deps.decode(input.png);

    if (input.png !== null && picture === null) {
      return { message: "The drawing could not be read.", ok: false };
    }

    if (to.kind === "gone") {
      return { message: to.message, ok: false };
    }

    const onto = pictureOf(to);

    if (picture === null) {
      return onto === null
        ? { message: "There is nothing to save.", ok: false }
        : place(to, unmarked(onto), input.pins);
    }

    const drawn = await write(
      onto?.pixelsPerDip ?? DRAWING_PIXELS_PER_DIP,
      picture,
      input.marks
    );

    if (stop?.aborted === true) {
      await forget(drawn);

      return { ok: true };
    }

    // Read again: the shelf can change while the picture is written.
    const now = destination();

    if (now.kind === "gone") {
      await forget(drawn);
    }

    return place(now, drawn, input.pins);
  };

  /** The marks' own copy: a new drawing is the user's own picture, copied even when the shelf can't save it (Round 6). A drawing that made its own item copies as that item, which Copy can check off. */
  const copyOwn = async (put: Put): Promise<CopyResult | null> => {
    const picture = attachedImage(
      deps.controller.item(put.placed.id),
      put.placed.attachmentId
    );

    return picture === undefined
      ? null
      : await deps.copies.copyOwnPicture(
          picture,
          put.lands === "row" ? put.placed.id : null
        );
  };

  /** Annotate's Copy and Save: the entry, as plain Copy gives it, when the picture is all it holds and the row opened it; else the picture alone. */
  const copyAnnotated = async (put: Put): Promise<CopyResult> => {
    const item = deps.controller.item(put.placed.id);

    return put.lands === "row" &&
      item !== undefined &&
      item.attachments.length === 1
      ? await deps.copies.copy(put.placed.id)
      : await deps.copies.copyPicture(put.placed.id, put.placed.attachmentId);
  };

  /**
   * Marks that went to an item of their own, new or annotated, bring it into
   * view, except on the screenshot card's item, which main announces, and on
   * one Copy and Save checked off, which folds away with its Undo and leaves
   * the shelf's keyboard where it is. Marks on an attachment leave the shelf
   * where the user was: in the details the picture was opened from, or on
   * the list.
   */
  const landed = (put: Put, checkedOff: readonly ItemId[]): void => {
    deps.added(put.placed.id, put.via);

    if (put.lands !== "row") {
      return;
    }

    if (put.shot) {
      deps.shotSaved(put.placed.id);
    } else if (!checkedOff.includes(put.placed.id)) {
      deps.focus(put.placed.id);
    }
  };

  /** The screenshot card's Annotate ended without a Save: main still says where the screenshot went, if it is still on the shelf. */
  const closedUnsaved = (): void => {
    const id = unannounced;

    unannounced = null;

    if (id !== null && deps.controller.item(id) !== undefined) {
      deps.shotClosed(id);
    }
  };

  /** Save or Retry closes the window on the marks: the save announces the screenshot's item itself, so the window's hide doesn't. */
  const closeOn = (put: Put, checkedOff: readonly ItemId[]): void => {
    unannounced = null;
    deps.close();
    landed(put, checkedOff);
  };

  /** The user's own Save: the window closes at once; a copy waits for its own save. */
  const saveAndClose = async (
    input: DrawingSaveInput,
    put: Put
  ): Promise<ActionResult> => {
    let copied: CopyResult | null = null;
    let saving: Promise<WriteResult> | null = null;

    if (input.copy) {
      const mine = put.own ? await copyOwn(put) : null;

      if (mine === null) {
        copied = await copyAnnotated(put);
      } else {
        copied = mine;
        saving = copied.ok ? deps.controller.persisted(put.rev) : null;
      }
    }

    const checkedOff =
      copied !== null && "completed" in copied ? copied.completed : [];

    closeOn(put, checkedOff);
    deps.show(copied, saving);

    if (checkedOff.length > 0) {
      deps.checkedOff(checkedOff);
    }

    return { ok: true };
  };

  /** Retry in a held quit: the window stays open until the disk holds the marks, and Cancel stops the wait. */
  const saveForQuit = async (
    put: Put,
    stop: AbortSignal
  ): Promise<ActionResult> => {
    made = put.placed;
    applied = deps.controller.item(put.placed.id) ?? null;

    const written = await Promise.race([
      deps.controller.persisted(put.rev),
      whenStopped(stop),
    ]);

    if (written === STOPPED || stop.aborted) {
      return { ok: true };
    }

    if (!written.ok) {
      return written;
    }

    closeOn(put, []);

    return { ok: true };
  };

  /** What the marks go to: where a held quit's save put them, else what the window opened as. */
  const target = (): DrawingTarget =>
    made === null ? opened : { ...made, kind: "attachment" };

  // Deleted, discarded or edited since, the shelf no longer holds these marks.
  const onShelf = (): boolean =>
    applied !== null &&
    made !== null &&
    deps.controller.item(made.id) === applied;

  /** Whether the shelf holds an earlier version of the marks: the picture they go to still exists. */
  const onShelfEarlier = (): boolean => {
    const now = target();

    if (now.kind === "new" || now.kind === "newAttachment") {
      return false;
    }

    return (
      attachedImage(deps.controller.item(now.id), now.attachmentId) !==
      undefined
    );
  };

  const run = async (input: DrawingSaveInput): Promise<ActionResult> => {
    // After Cancel the window keeps its marks, so the page shows no problem either.
    const stop = input.forQuit ? quitStop : null;

    if (stop?.aborted === true) {
      return { ok: true };
    }

    const put = await apply(input, stop);

    if ("ok" in put) {
      return put;
    }

    return stop === null
      ? await saveAndClose(input, put)
      : await saveForQuit(put, stop);
  };

  return {
    changed: () => {
      applied = null;
    },
    forQuit: (stop) => {
      quitStop = stop;
    },
    hidden: closedUnsaved,
    image: async () => await base,
    open: (to, opening) => {
      // A clean window takes the next drawing without hiding.
      closedUnsaved();
      opened = to;
      unannounced =
        to.kind === "attachment" && to.screenshot === true ? to.id : null;
      made = null;
      applied = null;
      error = null;
      openedPicture = opening?.picture ?? null;
      base = Promise.resolve(opening?.bytes ?? null);
    },
    opening: async (picture) => {
      // Read now: a write that no longer names the picture can delete it while the window is still open.
      const asShown = async (): Promise<DrawingOpening> => ({
        bytes: await read(picture.image.file),
        marks: [],
        picture: picture.image,
      });

      const { scene } = picture;

      if (scene === undefined) {
        return await asShown();
      }

      const [file, bytes] = await Promise.all([
        read(scene.file),
        scene.base === null ? null : read(scene.base.file),
      ]);

      const marks = file === null ? null : parseSceneFile(file);

      // Marks, or the picture under them, that can't be read: the picture opens as it shows, marks drawn in, as before they were kept.
      return marks === null || (scene.base !== null && bytes === null)
        ? await asShown()
        : { bytes, marks, picture: scene.base };
    },
    save: async (input) => {
      try {
        // A failed write says why in the shared words (Round 7).
        const result = await reportSaveError(async () => await run(input));

        error = result.ok ? null : result.message;

        return result;
      } finally {
        deps.ended();
      }
    },
    kept: () => {
      if (onShelf()) {
        return "asIs";
      }

      return onShelfEarlier() ? "earlier" : "none";
    },
    state: () => ({ error, onShelf: onShelf() }),
    target,
  };
};
