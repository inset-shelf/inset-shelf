import { entryAttachments, ownAttachmentId } from "@shared/entry";
import { fileEntry, pictureEntry, textEntry } from "@shared/fixtures/entries";
import type { ShelfItem } from "@shared/shelf";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

import { TooltipProvider } from "@/components/ui/tooltip";

import {
  AttachmentCount,
  AttachmentGrid,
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
const grid = (item: ShelfItem): string =>
  renderToStaticMarkup(
    createElement(
      TooltipProvider,
      null,
      createElement(AttachmentGrid, {
        active: null,
        handlers: { dragOut: ignore, open: ignore, remove: ignore },
        item,
        onPick: ignore,
      })
    )
  );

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
  it("shows an image's own picture as a tile with no remove, while its other files have one", () => {
    const item = pictureEntry({
      attachments: [attachedFile(1)],
      pins: [{ x: 1, y: 1 }],
    });

    expect(grid(item)).toContain('aria-label="Screenshot · Picture, 1 pin"');
    expect(removable(item)).toStrictEqual(["File 1.pdf"]);
  });

  it("keeps a file entry's own file", () => {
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
    const [own, file] = entryAttachments(item);

    expect([
      pickedAttachment(item, file?.id ?? null),
      pickedAttachment(item, null),
      pickedAttachment(pictureEntry(), file?.id ?? null)?.id,
      pickedAttachment(textEntry(), null),
    ]).toStrictEqual([file, own, ownAttachmentId(pictureEntry()), null]);
  });
});
