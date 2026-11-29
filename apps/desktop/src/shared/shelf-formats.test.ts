import { describe, expect, it } from "vite-plus/test";
import type { z } from "zod";

import v3 from "./fixtures/shelf-v3.json";
import {
  storedFilesOf,
  emptyShelf,
  ATTACHMENTS_MAX,
  SectionIdSchema,
  ShelfDocSchema,
} from "./shelf";
import type { ImageItem, AttachedImageSchema } from "./shelf";
import { parseShelfDocument } from "./shelf-formats";

const uuid = (n: number) =>
  `3f1c2b9e-4a7d-4e21-9b0c-5d8e6f7a1b${String(n).padStart(2, "0")}`;

const INBOX = SectionIdSchema.parse(uuid(1));

const IMAGE = {
  file: `${uuid(50)}.png`,
  heightPx: 600,
  pixelsPerDip: 2,
  widthPx: 960,
};

/** The ids in fixtures/shelf-v3.json. */
const uuid8 = (n: number) => `8c1d2e3f-4a5b-4c6d-8e7f-90a1b2c3d${n}`;

describe(parseShelfDocument, () => {
  // Shaped like a shelf saved by the first build testers ran.
  const firstFormat = {
    activeSectionId: uuid(1),
    items: [
      {
        createdAt: "2026-10-22T17:35:59.435Z",
        done: false,
        id: uuid(20),
        kind: "text",
        sectionId: uuid(1),
        text: "Building this little habit app\n",
        via: "selection",
      },
      {
        createdAt: "2026-10-22T17:40:00.000Z",
        done: true,
        id: uuid(21),
        image: {
          file: `${uuid(50)}.png`,
          heightPx: 600,
          pixelsPerDip: 2,
          widthPx: 960,
        },
        kind: "image",
        note: "",
        pin: { x: 480, y: 300 },
        sectionId: uuid(1),
        source: "Built-in Retina Display",
        via: "pin",
      },
    ],
    schemaVersion: 1,
    sections: [{ id: uuid(1), name: "Inbox" }],
  };

  it("upgrades the first format and keeps every item as it was", () => {
    const doc = parseShelfDocument(JSON.stringify(firstFormat));

    expect(doc?.schemaVersion).toBe(4);
    expect(doc?.items).toMatchObject([
      {
        attachments: [],
        color: null,
        context: null,
        description: "",
        due: null,
        id: uuid(20),
        steps: [],
        text: "Building this little habit app\n",
        windows: [],
      },
      {
        attachments: [],
        color: null,
        context: null,
        done: true,
        id: uuid(21),
        pins: [{ x: 480, y: 300 }],
        title: null,
      },
    ]);
    expect(ShelfDocSchema.safeParse(doc).success).toBeTruthy();
  });

  it("reads the current format as is and rejects anything else", () => {
    const current = emptyShelf(INBOX);

    expect(parseShelfDocument(JSON.stringify(current))).toStrictEqual(current);
    expect(
      parseShelfDocument(JSON.stringify({ ...firstFormat, schemaVersion: 5 }))
    ).toBeNull();
    expect(parseShelfDocument("{ not a shelf")).toBeNull();
  });

  describe("an image's kept marks (feedback round 13)", () => {
    const base = {
      file: `${uuid(50)}.png`,
      heightPx: 600,
      pixelsPerDip: 2,
      widthPx: 960,
    };

    const shelfWith = (
      fields: Partial<Pick<ImageItem, "image" | "scene">>
    ) => ({
      activeSectionId: uuid(1),
      items: [
        {
          attachments: [],
          color: null,
          context: null,
          createdAt: "2026-10-22T17:40:00.000Z",
          description: "",
          done: false,
          due: null,
          id: uuid(21),
          image: base,
          kind: "image",
          note: "",
          pins: [{ x: 480, y: 300 }],
          sectionId: uuid(1),
          source: null,
          steps: [],
          title: null,
          via: "area",
          windows: [],
          ...fields,
        },
      ],
      schemaVersion: 4,
      sections: [{ id: uuid(1), name: "Inbox" }],
    });

    it("reads an image saved before marks were kept exactly as it was, with no scene", () => {
      const old = shelfWith({});

      expect(parseShelfDocument(JSON.stringify(old))).toStrictEqual(old);
    });

    it("keeps the marks' file and the picture under them through a save and a read, and names all three files", () => {
      const kept = shelfWith({
        image: { ...base, file: `${uuid(51)}.png` },
        scene: { base, file: `${uuid(52)}.json` },
      });

      const read = parseShelfDocument(JSON.stringify(kept));
      const [item] = read?.items ?? [];

      expect({
        files: item === undefined ? [] : storedFilesOf(item),
        read,
      }).toStrictEqual({
        files: [`${uuid(51)}.png`, `${uuid(52)}.json`, `${uuid(50)}.png`],
        read: kept,
      });
    });

    it("names the marks' file of a drawing made on a blank page, which has no picture under them", () => {
      const read = parseShelfDocument(
        JSON.stringify(
          shelfWith({ scene: { base: null, file: `${uuid(52)}.json` } })
        )
      );

      const [item] = read?.items ?? [];

      expect(item === undefined ? [] : storedFilesOf(item)).toStrictEqual([
        `${uuid(50)}.png`,
        `${uuid(52)}.json`,
      ]);
    });

    it("rejects a scene whose marks are not a JSON file the app named", () => {
      expect(
        parseShelfDocument(
          JSON.stringify(
            shelfWith({ scene: { base: null, file: "../shelf.json" } })
          )
        )
      ).toBeNull();
    });
  });
});

const pictureAt = (n: number) => ({
  file: `${uuid(n)}.png`,
  heightPx: 600,
  pixelsPerDip: 2,
  widthPx: 960,
});

const attachedImage = (
  n: number,
  fields: Partial<z.input<typeof AttachedImageSchema>> = {}
) => ({
  addedAt: "2026-11-20T10:00:00.000Z",
  id: uuid(n),
  image: pictureAt(n + 1),
  kind: "image",
  name: "Screenshot 2026-11-20 at 10.00.00",
  pins: [],
  ...fields,
});

const attachedFile = (n: number, stored = `${uuid(n + 1)}.pdf`) => ({
  addedAt: "2026-11-20T10:01:00.000Z",
  file: { bytes: 2048, name: "Quote.pdf", stored },
  id: uuid(n),
  kind: "file",
});

const shelfWithAttachments = (attachments: readonly unknown[]) =>
  JSON.stringify({
    activeSectionId: uuid(1),
    items: [
      {
        attachments,
        color: null,
        context: null,
        createdAt: "2026-11-20T09:00:00.000Z",
        description: "",
        done: false,
        due: null,
        captured: null,
        html: null,
        id: uuid(20),
        kind: "text",
        links: [],
        sectionId: uuid(1),
        steps: [],
        text: "Chairs",
        via: "typed",
        windows: [],
      },
    ],
    schemaVersion: 4,
    sections: [{ id: uuid(1), name: "Inbox" }],
  });

describe("attachments on an item (format 4)", () => {
  /** A shelf as a version 3 build wrote it: every field spelled out, pretty-printed. */
  const v3Text = `${JSON.stringify(v3, null, 2)}\n`;

  it("reads a version 3 shelf as version 4, every item as it was with an empty attachment list", () => {
    const doc = parseShelfDocument(v3Text);

    expect(doc).toStrictEqual({
      ...v3,
      items: v3.items.map((item) => {
        const read = {
          ...item,
          attachments: [],
          context:
            item.context === null ? null : { ...item.context, code: null },
        };

        // A selection a version 3 build kept reads as captured as it stands.
        return item.kind === "text"
          ? {
              ...read,
              captured: item.via === "selection" ? item.text : null,
            }
          : read;
      }),
      schemaVersion: 4,
    });
    expect(doc === null ? [] : doc.items.map(storedFilesOf)).toStrictEqual([
      [`${uuid8(501)}.png`],
      [`${uuid8(502)}.png`, `${uuid8(504)}.json`, `${uuid8(503)}.png`],
      [`${uuid8(505)}.png`],
      [`${uuid8(506)}.png`, `${uuid8(507)}.json`],
      [`${uuid8(508)}.pdf`],
      [],
    ]);
  });

  it("reads what it saves back the same", () => {
    const doc = parseShelfDocument(v3Text);

    expect(parseShelfDocument(JSON.stringify(doc, null, 2))).toStrictEqual(doc);
  });

  it("keeps pictures, drawings and files attached to an item, and names every file they keep", () => {
    const text = shelfWithAttachments([
      attachedImage(30, {
        pins: [{ label: "Too close", x: 10, y: 20 }],
        scene: { base: pictureAt(32), file: `${uuid(33)}.json` },
      }),
      attachedImage(40, {
        name: "Drawing",
        scene: { base: null, file: `${uuid(42)}.json` },
      }),
      attachedFile(50),
    ]);

    const doc = parseShelfDocument(text);
    const [item] = doc?.items ?? [];

    expect(doc).toStrictEqual(JSON.parse(text));
    expect(item === undefined ? [] : storedFilesOf(item)).toStrictEqual([
      `${uuid(31)}.png`,
      `${uuid(33)}.json`,
      `${uuid(32)}.png`,
      `${uuid(41)}.png`,
      `${uuid(42)}.json`,
      `${uuid(51)}.pdf`,
    ]);
  });

  it("keeps where an attached picture or file was on disk, through a save, and drops a path that reads odd while keeping the attachment", () => {
    const text = shelfWithAttachments([
      {
        ...attachedImage(30),
        origin: "C:\\Users\\someone\\Pictures\\Plan.png",
      },
      { ...attachedFile(40), origin: "/Users/someone/Quotes/Quote.pdf" },
    ]);

    const doc = parseShelfDocument(text);

    expect(doc).toStrictEqual(JSON.parse(text));
    expect(parseShelfDocument(JSON.stringify(doc))).toStrictEqual(doc);

    const odd = parseShelfDocument(
      shelfWithAttachments([
        { ...attachedFile(40), origin: "Quotes/Quote.pdf" },
      ])
    );

    expect(odd?.items[0]?.attachments).toStrictEqual([
      { ...attachedFile(40), origin: undefined },
    ]);
  });

  it(`holds at most ${ATTACHMENTS_MAX}, each id once, and only files the app named`, () => {
    const full = Array.from({ length: ATTACHMENTS_MAX }, (_, at) =>
      attachedFile(30 + at * 2)
    );

    expect(parseShelfDocument(shelfWithAttachments(full))).not.toBeNull();
    expect(
      parseShelfDocument(shelfWithAttachments([...full, attachedFile(80)]))
    ).toBeNull();
    expect(
      parseShelfDocument(
        shelfWithAttachments([attachedFile(30), attachedFile(30)])
      )
    ).toBeNull();
    expect(
      parseShelfDocument(
        shelfWithAttachments([attachedFile(30, "../shelf.json")])
      )
    ).toBeNull();
    expect(
      parseShelfDocument(
        shelfWithAttachments([
          attachedImage(30, { image: { ...pictureAt(31), file: "a.png" } }),
        ])
      )
    ).toBeNull();
  });
});

describe("migration to version 3", () => {
  const secondFormat = {
    activeSectionId: uuid(1),
    items: [
      {
        color: "blue",
        context: null,
        createdAt: "2026-10-22T17:40:00.000Z",
        done: false,
        id: uuid(21),
        image: IMAGE,
        kind: "image",
        note: "The button",
        pin: { x: 480, y: 300 },
        sectionId: uuid(1),
        source: "Built-in Retina Display",
        via: "pin",
      },
      {
        color: null,
        context: null,
        createdAt: "2026-10-22T17:41:00.000Z",
        done: true,
        id: uuid(22),
        image: IMAGE,
        kind: "image",
        note: "",
        pin: null,
        sectionId: uuid(1),
        source: null,
        via: "area",
      },
      {
        color: null,
        context: null,
        createdAt: "2026-10-22T17:42:00.000Z",
        done: false,
        file: { bytes: 12, name: "notes.txt", stored: `${uuid(60)}.txt` },
        id: uuid(23),
        kind: "file",
        note: "read later",
        sectionId: uuid(1),
      },
    ],
    schemaVersion: 2,
    sections: [{ id: uuid(1), name: "Inbox" }],
  };

  it("turns one pin into pin 1, no pin into none, and keeps every field", () => {
    const doc = parseShelfDocument(JSON.stringify(secondFormat));

    expect(doc?.schemaVersion).toBe(4);
    expect(doc?.items).toMatchObject([
      {
        attachments: [],
        color: "blue",
        description: "",
        due: null,
        note: "The button",
        pins: [{ x: 480, y: 300 }],
        source: "Built-in Retina Display",
        steps: [],
        title: null,
        windows: [],
      },
      { attachments: [], done: true, pins: [] },
      {
        attachments: [],
        file: { name: "notes.txt" },
        note: "read later",
        title: null,
      },
    ]);
    expect(doc?.items[0]).not.toHaveProperty("pin");
    expect(ShelfDocSchema.safeParse(doc).success).toBeTruthy();
  });

  it("reads its own output back unchanged", () => {
    const doc = parseShelfDocument(JSON.stringify(secondFormat));
    const again = parseShelfDocument(JSON.stringify(doc));

    expect(again).toStrictEqual(doc);
  });
});
