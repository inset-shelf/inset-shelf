import {
  entry,
  fileEntry,
  pictureAttachment,
  pictureEntry,
  textEntry,
} from "@shared/fixtures/entries";
import type { AttachmentId, ShelfItem } from "@shared/shelf";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

import { TooltipProvider } from "@/components/ui/tooltip";

import {
  AttachmentCount,
  AttachmentGrid,
  AttachmentStrip,
  attachmentFolder,
  labelledPicture,
  selectedAttachment,
  sourceFile,
} from "./attachment-strip";

const uuid = (n: number): string =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const attachedFile = (n: number) => ({
  addedAt: "2026-11-20T10:00:00.000Z",
  file: { bytes: 3, name: `File ${n}.pdf`, stored: `${uuid(300 + n)}.pdf` },
  id: uuid(400 + n),
  kind: "file" as const,
});

const ignore = (): void => {};

/** Details' tiles for an entry, as the page gets them. */
const grid = (
  item: ShelfItem,
  home: string | null = null,
  active: AttachmentId | null = null
): string =>
  renderToStaticMarkup(
    createElement(
      TooltipProvider,
      null,
      createElement(AttachmentGrid, {
        active,
        handlers: { dragOut: ignore, open: ignore, remove: ignore },
        home,
        item,
        onPick: ignore,
      })
    )
  );

/** An open row's tiles for these attachments, as the page gets them. */
const strip = (attachments: ShelfItem["attachments"], home: string): string =>
  renderToStaticMarkup(
    createElement(AttachmentStrip, {
      attachments,
      handlers: { dragOut: ignore, open: ignore },
      home,
      onMore: ignore,
      onSelect: ignore,
      strip: { more: 0, shown: attachments.length },
    })
  );

const attribute = (tag: string, name: string): string | null =>
  new RegExp(`\\s${name}="(?<value>[^"]*)"`, "u").exec(tag)?.groups?.value ??
  null;

/** What each tile in `html` is named, and its tooltip. */
const tiles = (html: string) =>
  [...html.matchAll(/<button[^>]*draggable[^>]*>/gu)].map(([tag]) => ({
    label: attribute(tag, "aria-label"),
    title: attribute(tag, "title"),
  }));

const HOME = "/Users/anna";

/** Three files from three folders, the last outside home, and a pasted picture, which came from none. */
const fromThreeFolders = (): ShelfItem =>
  textEntry({
    attachments: [
      { ...attachedFile(1), origin: "/Users/anna/Projects/Handover/1.pdf" },
      { ...attachedFile(2), origin: "/Users/anna/Documents/Offers/2.pdf" },
      { ...attachedFile(3), origin: "/Volumes/Share/Scans/3.pdf" },
      pictureAttachment({ id: uuid(404), name: "Pasted image" }),
    ],
  });

/** The names of the tiles details offer to remove. */
const removable = (item: ShelfItem): string[] =>
  [...grid(item).matchAll(/aria-label="Remove (?<name>[^"]+)"/gu)].map(
    (match) => match.groups?.name ?? ""
  );

describe(AttachmentCount, () => {
  it("counts up to the most an entry can be given, and past it alone", () => {
    expect(
      [3, 12, 13].map((count) =>
        renderToStaticMarkup(createElement(AttachmentCount, { count }))
      )
    ).toStrictEqual([
      expect.stringContaining(">3/12<"),
      expect.stringContaining(">12/12<"),
      expect.stringContaining(">13<"),
    ]);
  });
});

describe(AttachmentGrid, () => {
  it("shows a former image's picture as a tile, and offers to remove either of its two attachments", () => {
    const item = pictureEntry({
      attachments: [attachedFile(1)],
      pins: [{ x: 1, y: 1 }],
    });

    expect(grid(item)).toContain('aria-label="Screenshot · Picture, 1 pin"');
    expect(removable(item)).toStrictEqual(["Screenshot", "File 1.pdf"]);
  });

  it("keeps a wordless file entry's one file", () => {
    expect(removable(fileEntry())).toStrictEqual([]);
  });

  it("keeps the last attachment of an entry with no words, and offers it once there are words", () => {
    expect(
      removable(textEntry({ attachments: [attachedFile(1)], text: "   " }))
    ).toStrictEqual([]);
    expect(
      removable(textEntry({ attachments: [attachedFile(1)] }))
    ).toStrictEqual(["File 1.pdf"]);
  });
});

/** Two files from two folders, a pasted picture with pins and one without, in that order. */
const twoFilesTwoPictures = (pinned: number[] = [2]): ShelfItem =>
  textEntry({
    attachments: [
      { ...attachedFile(1), origin: "/Users/anna/Projects/Handover/1.pdf" },
      { ...attachedFile(2), origin: "/Users/anna/Documents/Offers/2.pdf" },
      pictureAttachment({
        id: uuid(403),
        name: "Board",
        pins: pinned.includes(2) ? [{ x: 1, y: 1 }] : [],
      }),
      pictureAttachment({
        id: uuid(404),
        name: "Desk",
        pins: pinned.includes(3) ? [{ x: 2, y: 2 }] : [],
      }),
    ],
  });

const idAt = (item: ShelfItem, index: number) =>
  item.attachments[index]?.id ?? null;

describe(selectedAttachment, () => {
  it("is the tile picked, else the first picture with pins, else none", () => {
    const item = twoFilesTwoPictures();

    expect(
      [idAt(item, 1), idAt(item, 3), null].map(
        (picked) => selectedAttachment(item, picked)?.id ?? null
      )
    ).toStrictEqual([idAt(item, 1), idAt(item, 3), idAt(item, 2)]);
    expect(selectedAttachment(twoFilesTwoPictures([]), null)).toBeNull();
  });

  it("hands a picked tile that was removed over as if none was picked", () => {
    const item = twoFilesTwoPictures();

    const removed = pictureAttachment({ id: uuid(499) }).id;

    expect(selectedAttachment(item, removed)?.id).toBe(idAt(item, 2));
    expect(selectedAttachment(textEntry(), removed)).toBeNull();
  });
});

describe(labelledPicture, () => {
  it("is an entry's one picture with pins, whichever tile is selected or none", () => {
    const item = twoFilesTwoPictures();

    expect(
      [idAt(item, 0), idAt(item, 2), idAt(item, 3), null].map(
        (picked) =>
          labelledPicture(item, selectedAttachment(item, picked))?.id ?? null
      )
    ).toStrictEqual([
      idAt(item, 2),
      idAt(item, 2),
      idAt(item, 2),
      idAt(item, 2),
    ]);
  });

  it("follows the selected picture among several with pins, and is the first while a file or nothing is selected", () => {
    const item = twoFilesTwoPictures([2, 3]);

    expect(
      [idAt(item, 3), idAt(item, 2), idAt(item, 0), null].map(
        (picked) =>
          labelledPicture(item, selectedAttachment(item, picked))?.id ?? null
      )
    ).toStrictEqual([
      idAt(item, 3),
      idAt(item, 2),
      idAt(item, 2),
      idAt(item, 2),
    ]);
  });

  it("is none when no picture has pins", () => {
    const item = twoFilesTwoPictures([]);

    expect(
      labelledPicture(item, selectedAttachment(item, idAt(item, 2)))
    ).toBeNull();
  });
});

/** What Source names with this tile picked in details. */
const named = (item: ShelfItem, picked: AttachmentId | null) =>
  sourceFile(item, selectedAttachment(item, picked), HOME);

describe(sourceFile, () => {
  it("names the selected file by its own path, from home", () => {
    const item = twoFilesTwoPictures([]);

    expect(
      [idAt(item, 0), idAt(item, 1)].map((picked) => named(item, picked))
    ).toStrictEqual([
      { attachmentId: idAt(item, 0), shown: "~/Projects/Handover/1.pdf" },
      { attachmentId: idAt(item, 1), shown: "~/Documents/Offers/2.pdf" },
    ]);
  });

  it("names a file outside home by its whole path", () => {
    const item = fromThreeFolders();

    expect(named(item, idAt(item, 2))).toStrictEqual({
      attachmentId: idAt(item, 2),
      shown: "/Volumes/Share/Scans/3.pdf",
    });
  });

  it("is the entry's with no tile selected, or one that came from no folder: none for typed words", () => {
    const item = twoFilesTwoPictures([]);

    expect([named(item, null), named(item, idAt(item, 2))]).toStrictEqual([
      null,
      null,
    ]);
  });

  it("is the folder an entry added as files came from, as its row says, until one of its tiles is selected", () => {
    const item = entry({
      attachments: [
        { ...attachedFile(1), origin: "/Users/anna/Projects/Handover/1.pdf" },
        pictureAttachment({ id: uuid(403) }),
      ],
      text: "",
      via: "file",
    });

    expect([named(item, null), named(item, idAt(item, 1))]).toStrictEqual([
      { attachmentId: idAt(item, 0), shown: "~/Projects/Handover" },
      { attachmentId: idAt(item, 0), shown: "~/Projects/Handover" },
    ]);
    expect(named(item, idAt(item, 0))).toStrictEqual({
      attachmentId: idAt(item, 0),
      shown: "~/Projects/Handover/1.pdf",
    });
  });
});

/** Which of the tiles in `html` say they are the selected one. */
const current = (html: string) =>
  [...html.matchAll(/<button[^>]*draggable[^>]*>/gu)].map(
    ([tag]) => attribute(tag, "aria-current") === "true"
  );

describe("a selected tile", () => {
  it("is the current one of details' tiles, a file as a picture", () => {
    const item = twoFilesTwoPictures();

    expect(
      [idAt(item, 1), idAt(item, 2)].map((active) =>
        current(grid(item, HOME, active))
      )
    ).toStrictEqual([
      [false, true, false, false],
      [false, false, true, false],
    ]);
  });
});

describe(attachmentFolder, () => {
  it("is the folder a tile came from, from home, and none for a pasted picture", () => {
    expect(
      fromThreeFolders().attachments.map((tile) => attachmentFolder(tile, HOME))
    ).toStrictEqual([
      "~/Projects/Handover",
      "~/Documents/Offers",
      "/Volumes/Share/Scans",
      null,
    ]);
  });
});

describe("a tile's folder", () => {
  it("is part of each details tile's name, and a pasted picture names none", () => {
    expect(
      tiles(grid(fromThreeFolders(), HOME)).map((tile) => tile.label)
    ).toStrictEqual([
      "File 1.pdf · 3 bytes, from ~/Projects/Handover",
      "File 2.pdf · 3 bytes, from ~/Documents/Offers",
      "File 3.pdf · 3 bytes, from /Volumes/Share/Scans",
      "Pasted image · Picture",
    ]);
  });

  it("shows under each open-row tile's name in its tooltip and is part of its name, and a pasted picture names none", () => {
    expect(tiles(strip(fromThreeFolders().attachments, HOME))).toStrictEqual([
      {
        label: "File 1.pdf · 3 bytes, from ~/Projects/Handover",
        title:
          "File 1.pdf · 3 bytes\nFrom ~/Projects/Handover\nDouble-click to open, or drag into another app",
      },
      {
        label: "File 2.pdf · 3 bytes, from ~/Documents/Offers",
        title:
          "File 2.pdf · 3 bytes\nFrom ~/Documents/Offers\nDouble-click to open, or drag into another app",
      },
      {
        label: "File 3.pdf · 3 bytes, from /Volumes/Share/Scans",
        title:
          "File 3.pdf · 3 bytes\nFrom /Volumes/Share/Scans\nDouble-click to open, or drag into another app",
      },
      {
        label: "Pasted image · Picture",
        title:
          "Pasted image · Picture\nDouble-click to open, or drag into another app",
      },
    ]);
  });
});
