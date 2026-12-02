import {
  fileEntry,
  pictureAttachment,
  pictureEntry,
  textEntry,
} from "@shared/fixtures/entries";
import type { ShelfItem } from "@shared/shelf";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

import { TooltipProvider } from "@/components/ui/tooltip";

import {
  AttachmentCount,
  AttachmentGrid,
  AttachmentStrip,
  attachmentFolder,
  pickedAttachment,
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
const grid = (item: ShelfItem, home: string | null = null): string =>
  renderToStaticMarkup(
    createElement(
      TooltipProvider,
      null,
      createElement(AttachmentGrid, {
        active: null,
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

describe(pickedAttachment, () => {
  it("is the tile picked, else the first, so a removed one hands over to it", () => {
    const item = pictureEntry({ attachments: [attachedFile(1)] });
    const [own, file] = item.attachments;

    expect([
      pickedAttachment(item, file?.id ?? null),
      pickedAttachment(item, null),
      pickedAttachment(pictureEntry(), file?.id ?? null)?.id,
      pickedAttachment(textEntry(), null),
    ]).toStrictEqual([file, own, pictureEntry().attachments[0]?.id, null]);
  });
});

describe(attachmentFolder, () => {
  it("is the folder of the tile picked in details, from home, and none for a pasted picture", () => {
    const item = fromThreeFolders();

    expect(
      [...item.attachments.map((each) => each.id), null].map((picked) => {
        const tile = pickedAttachment(item, picked);

        return tile === null ? null : attachmentFolder(tile, HOME);
      })
    ).toStrictEqual([
      "~/Projects/Handover",
      "~/Documents/Offers",
      "/Volumes/Share/Scans",
      null,
      "~/Projects/Handover",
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
        title: "File 1.pdf · 3 bytes\nFrom ~/Projects/Handover",
      },
      {
        label: "File 2.pdf · 3 bytes, from ~/Documents/Offers",
        title: "File 2.pdf · 3 bytes\nFrom ~/Documents/Offers",
      },
      {
        label: "File 3.pdf · 3 bytes, from /Volumes/Share/Scans",
        title: "File 3.pdf · 3 bytes\nFrom /Volumes/Share/Scans",
      },
      {
        label: "Pasted image · Picture",
        title:
          "Pasted image · Picture\nClick to open, or drag into another app",
      },
    ]);
  });
});
