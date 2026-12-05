import { pathToFileURL } from "node:url";

import type { CopyResult } from "@shared/contracts";
import { attachmentIn, hasWords } from "@shared/entry";
import {
  copiedNote,
  copiesAsShown,
  htmlWithPicture,
  inlineKey,
  itemDetailsHtml,
  itemDetailsText,
  itemSourceText,
  itemsAsList,
  itemTextWithLink,
  lonePicture,
} from "@shared/shelf";
import type {
  AttachedImage,
  Attachment,
  AttachmentId,
  InlinePicture,
  InlinePictures,
  ItemId,
  Picture,
  ShelfDoc,
  ShelfItem,
} from "@shared/shelf";

import type { ClipboardData, CopyGate, Payload } from "./copy-gate";
import { attachedFileName } from "./export-name";
import { cutTo, hasRoom, roomBeside } from "./name-fit";
import type { NameRoom } from "./name-fit";

/** The macOS pasteboard type for a file, which Electron reaches through its raw formats. */
const MAC_FILE_URL =
  'electron application/osclipboard;format="public.file-url"';

/**
 * How a Mac copy of several files lays them out. True: the first through
 * MAC_FILE_URL, on the pasteboard item that holds the words, and the rest
 * through a URI list, one item each, as Finder copies files. False, the
 * fallback should a real pasteboard keep fewer files: every file through the
 * URI list, after an item of the words' own. One file always goes through
 * MAC_FILE_URL.
 */
const MAC_FIRST_FILE_RAW = true;

/** A picture's PNG with its pins drawn in. */
export interface ExportedPng {
  readonly png: Buffer;
  readonly widthPx: number;
}

/** Pictures inside copied HTML are scaled to at most this many pixels on their long side. */
export const INLINE_SIDE_MAX = 1600;

/** Copied HTML stops taking pictures past this many characters; the rest go by name. */
export const INLINE_HTML_MAX = 20_000_000;

/**
 * Where Plain Copy's files wait for a paste. Each copy has a folder of its
 * own, which stays for as long as the clipboard names its files: until a
 * later copy's files take their place.
 */
export interface CopyStaging {
  /** A folder of its own for one copy's files. */
  readonly open: () => string;
  /** What a file's name must fit in to be staged in `folder`. */
  readonly room: (folder: string) => NameRoom;
  /**
   * A copy of an attachment under `name` in `folder`: a file as itself, a
   * picture as a PNG with its pins drawn in; null when it can't be read. The
   * bytes are written off the main thread.
   */
  readonly stage: (
    folder: string,
    attachment: Attachment,
    name: string
  ) => Promise<string | null>;
  /** The copy reached the clipboard, so the files of the copy before it go; or it didn't, and its own go. */
  readonly settle: (folder: string, reached: boolean) => Promise<void>;
}

export interface CopyCommandDeps {
  readonly gate: CopyGate;
  /** The picture with its pins drawn in, scaled down to `longSideMax` pixels on its long side when given. */
  readonly exportImage: (
    picture: Picture,
    longSideMax?: number
  ) => ExportedPng | null;
  readonly staging: CopyStaging;
  readonly mac: boolean;
  /** The user's home folder: Copy with Details writes a file's folder from it as "~". */
  readonly home: string;
  /**
   * Items copied with Copy or Copy as List; the setting may check them off,
   * and it returns those it did. Only their ids: the copy took them as they
   * were when it started, and anything done with them now must read the
   * shelf as it is.
   */
  readonly onCopied: (
    ids: readonly ItemId[],
    kind: "item" | "list"
  ) => readonly ItemId[];
}

/** Every copy the app offers. Each one goes through the gate. */
export interface CopyCommands {
  /** ⌘C, Edit › Copy, Copy in the menus, and Copy and Save in the drawing window. */
  readonly copy: (id: ItemId) => Promise<CopyResult>;
  /** ⌥⌘C, Copy with Details. */
  readonly copyDetails: (id: ItemId) => Promise<CopyResult>;
  readonly copyWithLink: (id: ItemId) => Promise<CopyResult>;
  /** Copy Source: where the item came from, unabridged. */
  readonly copySource: (id: ItemId) => Promise<CopyResult>;
  /** ⇧⌘C, Copy as List, and ⌘C with several items picked. */
  readonly copyList: (ids: readonly ItemId[]) => Promise<CopyResult>;
  /** The screenshot card's Copy: its own picture, so no save is waited for. */
  readonly copyScreenshot: (png: Uint8Array) => Promise<CopyResult>;
  /**
   * A new drawing's Copy and Save, as it was just made: its own picture, so
   * no save is waited for. `copied`: the item the drawing made, which Copy
   * may check off; null for one attached to an item.
   */
  readonly copyOwnPicture: (
    picture: Picture,
    copied: ItemId | null
  ) => Promise<CopyResult>;
  /** Copy and Save for an attached picture: that picture alone, with its pins, once the disk holds it. */
  readonly copyPicture: (
    id: ItemId,
    attachmentId: AttachmentId
  ) => Promise<CopyResult>;
}

const text = (value: string): Blob => new Blob([value], { type: "text/plain" });

const GONE: Payload = { problem: "This item no longer exists." };

/** A copy made, with the items it checked off when there are any. */
const withCompleted = (
  result: CopyResult,
  completed: readonly ItemId[]
): CopyResult => (completed.length === 0 ? result : { completed, ok: true });

const itemIn = (doc: ShelfDoc, id: ItemId): ShelfItem | undefined =>
  doc.items.find((item) => item.id === id);

const htmlBlob = (value: string): Blob =>
  new Blob([value], { type: "text/html" });

const pngBlob = (png: Buffer): Blob => new Blob([png], { type: "image/png" });

/** Words as Copy gives them: text, and the HTML the shelf renders when there is any. */
const wordsData = (words: ReturnType<typeof copiedNote>): ClipboardData =>
  words.html === null
    ? { "text/plain": text(words.text) }
    : { "text/html": htmlBlob(words.html), "text/plain": text(words.text) };

/** A name as Finder and File Explorer compare them: case and how an accent is spelled don't count. */
const sameName = (name: string): string => name.normalize("NFC").toLowerCase();

/**
 * `stem 2.ext`, or the first number after it whose name isn't taken. A stem
 * too long for the number and the extension in `room` is cut to fit them,
 * and an extension that leaves it no room is cut as part of the stem.
 */
const numbered = (
  taken: ReadonlySet<string>,
  room: NameRoom,
  stem: string,
  extension: string,
  n = 2
): string => {
  const end = ` ${n}${extension}`;
  const left = roomBeside(room, end);

  if (!hasRoom(left)) {
    return numbered(taken, room, `${stem}${extension}`, "", n);
  }

  const name = `${cutTo(stem, left)}${end}`;

  return taken.has(sameName(name))
    ? numbered(taken, room, stem, extension, n + 1)
    : name;
};

/**
 * Each of `things` under a name of its own, so a paste into one folder
 * replaces none: the first to have a name keeps it, and the rest take
 * " 2", " 3" before the extension, the first number no other name has.
 */
const uniqueNames = <T>(
  things: readonly T[],
  nameOf: (thing: T) => string,
  room: NameRoom
): readonly (readonly [T, string])[] => {
  const taken = new Set(things.map((thing) => sameName(nameOf(thing))));
  const kept = new Set<string>();

  return things.map((thing) => {
    const name = nameOf(thing);

    if (!kept.has(sameName(name))) {
      kept.add(sameName(name));

      return [thing, name];
    }

    const dot = name.lastIndexOf(".");

    const unique =
      dot > 0
        ? numbered(taken, room, name.slice(0, dot), name.slice(dot))
        : numbered(taken, room, name, "");

    taken.add(sameName(unique));

    return [thing, unique];
  });
};

const uriList = (urls: readonly string[]): Blob =>
  new Blob([urls.join("\r\n")], { type: "text/uri-list" });

/** Files as Finder and File Explorer copy them, by URL. On Windows a URI list becomes a file drop list (CF_HDROP). */
const filesData = (urls: readonly string[], mac: boolean): ClipboardData => {
  const [first, ...rest] = urls;

  if (!mac || first === undefined || (rest.length > 0 && !MAC_FIRST_FILE_RAW)) {
    return { "text/uri-list": uriList(urls) };
  }

  return rest.length === 0
    ? { [MAC_FILE_URL]: new Blob([first]) }
    : { [MAC_FILE_URL]: new Blob([first]), "text/uri-list": uriList(rest) };
};

export const createCopyCommands = (deps: CopyCommandDeps): CopyCommands => {
  /**
   * Exports pictures for copied HTML in order, scaled down, until the HTML
   * would pass INLINE_HTML_MAX: that one and every later one go by name.
   */
  const inliner = () => {
    let room = INLINE_HTML_MAX;

    return (
      picture: Picture,
      alt: string
    ): InlinePicture | "missing" | undefined => {
      if (room <= 0) {
        return undefined;
      }

      const exported = deps.exportImage(picture, INLINE_SIDE_MAX);

      if (exported === null) {
        return "missing";
      }

      const base64 = exported.png.toString("base64");

      if (base64.length > room) {
        room = 0;

        return undefined;
      }

      room -= base64.length;

      return {
        alt,
        base64,
        width: picture.image.widthPx / picture.image.pixelsPerDip,
      };
    };
  };

  const attachedPictures = (
    items: readonly ShelfItem[],
    inline: ReturnType<typeof inliner>
  ): InlinePictures =>
    new Map(
      items.flatMap((item) =>
        item.attachments.flatMap((attachment) => {
          const picture =
            attachment.kind === "image"
              ? inline(attachment, attachment.name)
              : undefined;

          return picture === undefined
            ? []
            : [[inlineKey(item, attachment), picture]];
        })
      )
    );

  /** Copy with Details: plain text, and HTML for words the shelf renders or an entry with pictures or files, its pictures inside it. */
  const detailsData = (item: ShelfItem): Payload => {
    const plain = text(itemDetailsText(item, deps.home));

    if (!copiesAsShown(item) && item.attachments.length === 0) {
      return { data: { "text/plain": plain } };
    }

    return {
      data: {
        "text/html": htmlBlob(
          itemDetailsHtml(item, attachedPictures([item], inliner()), deps.home)
        ),
        "text/plain": plain,
      },
    };
  };

  /**
   * One picture with the words: the picture as itself, so it pastes as one,
   * and the words as text beside it, in HTML with the picture inside it when
   * the shelf renders them, so apps that paste formatting keep both.
   */
  const pictureData = (item: ShelfItem, picture: AttachedImage): Payload => {
    const exported = deps.exportImage(picture);

    if (exported === null) {
      return { problem: "The image can’t be read." };
    }

    const image = pngBlob(exported.png);

    if (!hasWords(item)) {
      return { data: { "image/png": image } };
    }

    const words = copiedNote(item);

    const inline =
      words.html === null ? undefined : inliner()(picture, picture.name);

    return {
      data: {
        ...wordsData(
          words.html === null || inline === undefined || inline === "missing"
            ? words
            : { ...words, html: htmlWithPicture(words.html, inline) }
        ),
        "image/png": image,
      },
    };
  };

  /**
   * Pictures and files as files, under names that differ, and the words as
   * text, else the files' names. No HTML: an app that takes it would paste
   * the words and leave the files. The files are staged one at a time, so a
   * dozen large ones never crowd out the shelf's own writes, and the first
   * that can't be read ends the copy.
   */
  const filesPayload = async (
    item: ShelfItem,
    attachments: readonly Attachment[],
    folder: string
  ): Promise<Payload> => {
    const room = deps.staging.room(folder);

    const named = uniqueNames(
      attachments,
      (attachment) => attachedFileName(attachment, room),
      room
    );

    const urls: string[] = [];

    for (const [attachment, name] of named) {
      // oxlint-disable-next-line no-await-in-loop -- one file at a time, in order.
      const file = await deps.staging.stage(folder, attachment, name);

      if (file === null) {
        return {
          problem:
            attachment.kind === "file"
              ? "The file can’t be read."
              : "The image can’t be read.",
        };
      }

      urls.push(pathToFileURL(file).href);
    }

    return {
      data: {
        ...filesData(urls, deps.mac),
        "text/plain": text(
          hasWords(item)
            ? copiedNote(item).text
            : named.map(([, name]) => name).join("\n")
        ),
      },
    };
  };

  /**
   * Plain Copy: the entry's words, with its pictures and files. One picture
   * goes as a picture; any file, or several pictures, go as files, staged in
   * the folder `stageIn` opens.
   */
  const entryPayload = (
    item: ShelfItem,
    stageIn: () => string
  ): Payload | Promise<Payload> => {
    const { attachments } = item;
    const [first, ...more] = attachments;

    if (first === undefined) {
      return { data: wordsData(copiedNote(item)) };
    }

    return first.kind === "image" && more.length === 0
      ? pictureData(item, first)
      : filesPayload(item, attachments, stageIn());
  };

  /**
   * Entries as one numbered list, each one's pictures under its line in the
   * HTML, and the first lone picture (pins drawn in) after it, so apps that
   * paste formatting show the pictures with the words and the rest keep the
   * words. Without any line, that picture alone.
   */
  const listData = (items: readonly ShelfItem[]): Payload => {
    const listed = items.filter((item) => lonePicture(item) === null);
    const list = itemsAsList(listed, attachedPictures(listed, inliner()));
    const lone = items.map(lonePicture).find((picture) => picture !== null);
    const exported = lone === undefined ? null : deps.exportImage(lone);

    if (list.count === 0) {
      return exported === null
        ? { problem: "There is nothing to copy." }
        : {
            data: {
              "image/png": pngBlob(exported.png),
            },
          };
    }

    const html =
      exported === null || lone === undefined
        ? list.html
        : htmlWithPicture(list.html, {
            alt: lone.name,
            base64: exported.png.toString("base64"),
            width: exported.widthPx / lone.image.pixelsPerDip,
          });

    const data: ClipboardData = {
      "text/html": new Blob([html], { type: "text/html" }),
      "text/plain": text(list.text),
    };

    return { data };
  };

  const copyText = async (
    id: ItemId,
    format: (item: ShelfItem) => string
  ): Promise<CopyResult> =>
    await deps.gate.copy([id], (doc) => {
      const item = itemIn(doc, id);

      return item === undefined
        ? GONE
        : { data: { "text/plain": text(format(item)) } };
    });

  return {
    copy: async (id) => {
      let copied: ShelfItem | undefined;
      let folder: string | undefined;

      const stageIn = (): string => {
        folder = deps.staging.open();

        return folder;
      };

      // Only files wait: words or one picture reach the clipboard in the order they were copied.
      const payload = (doc: ShelfDoc): Payload | Promise<Payload> => {
        copied = itemIn(doc, id);

        return copied === undefined ? GONE : entryPayload(copied, stageIn);
      };

      const result = await deps.gate.copy([id], payload);

      if (folder !== undefined) {
        await deps.staging.settle(folder, result.ok);
      }

      return result.ok && copied !== undefined
        ? withCompleted(result, deps.onCopied([copied.id], "item"))
        : result;
    },
    copyDetails: async (id) =>
      await deps.gate.copy([id], (doc) => {
        const item = itemIn(doc, id);

        return item === undefined ? GONE : detailsData(item);
      }),
    copyList: async (ids) => {
      let copied: readonly ShelfItem[] = [];

      const result = await deps.gate.copy(ids, (doc) => {
        copied = ids.flatMap((id) => {
          const item = itemIn(doc, id);

          return item === undefined ? [] : [item];
        });

        return listData(copied);
      });

      return result.ok
        ? withCompleted(
            result,
            deps.onCopied(
              copied.map((item) => item.id),
              "list"
            )
          )
        : result;
    },
    copyOwnPicture: async (picture, copied) => {
      const exported = deps.exportImage(picture);

      if (exported === null) {
        return { message: "The image can’t be read.", ok: false };
      }

      const result = await deps.gate.copyOwn({
        "image/png": pngBlob(exported.png),
      });

      return result.ok && copied !== null
        ? withCompleted(result, deps.onCopied([copied], "item"))
        : result;
    },
    copyPicture: async (id, attachmentId) =>
      await deps.gate.copy([id], (doc) => {
        const attachment = attachmentIn(itemIn(doc, id), attachmentId);

        if (attachment?.kind !== "image") {
          return { problem: "This picture is no longer on the shelf." };
        }

        const exported = deps.exportImage(attachment);

        return exported === null
          ? { problem: "The image can’t be read." }
          : {
              data: {
                "image/png": pngBlob(exported.png),
              },
            };
      }),
    copyScreenshot: async (png) =>
      await deps.gate.copyOwn({
        "image/png": new Blob([png], { type: "image/png" }),
      }),
    copySource: async (id) => await copyText(id, itemSourceText),
    copyWithLink: async (id) => await copyText(id, itemTextWithLink),
  };
};
