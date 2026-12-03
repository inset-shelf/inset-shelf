import { describe, expect, it } from "vite-plus/test";
import type { z } from "zod";

import { fileEntry, pictureEntry, textEntry } from "./fixtures/entries";
import v3 from "./fixtures/shelf-v3.json";
import v4Archived from "./fixtures/shelf-v4-archived.json";
import v4 from "./fixtures/shelf-v4.json";
import {
  AttachmentIdSchema,
  copiedNote,
  ItemIdSchema,
  storedFilesOf,
  emptyShelf,
  ATTACHMENTS_KEPT_MAX,
  SectionIdSchema,
  ShelfDocSchema,
} from "./shelf";
import type { AttachedImageSchema } from "./shelf";
import type { ImageItemV4Schema } from "./shelf-formats";
import {
  entryWords,
  FileItemV4Schema,
  ownAttachmentId,
  parseShelfDocument,
  upgradeItemV4,
} from "./shelf-formats";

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

    expect(doc?.schemaVersion).toBe(5);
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
        attachments: [
          {
            display: "Built-in Retina Display",
            id: uuid(21),
            name: "Pinned spot",
            pins: [{ x: 480, y: 300 }],
          },
        ],
        color: null,
        context: null,
        done: true,
        id: uuid(21),
        text: "",
        via: "pin",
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
      fields: Partial<
        Pick<z.input<typeof ImageItemV4Schema>, "image" | "scene">
      >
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

    it("reads an image saved before marks were kept with no scene", () => {
      const read = parseShelfDocument(JSON.stringify(shelfWith({})));

      expect(read?.items[0]?.attachments).toStrictEqual([
        {
          addedAt: "2026-10-22T17:40:00.000Z",
          id: uuid(21),
          image: base,
          kind: "image",
          name: "Screen area",
          pins: [{ x: 480, y: 300 }],
        },
      ]);
    });

    it("keeps the marks' file and the picture under them through a save and a read, and names all three files", () => {
      const kept = shelfWith({
        image: { ...base, file: `${uuid(51)}.png` },
        scene: { base, file: `${uuid(52)}.json` },
      });

      const read = parseShelfDocument(JSON.stringify(kept));
      const [item] = read?.items ?? [];

      expect({
        again: parseShelfDocument(JSON.stringify(read)),
        files: item === undefined ? [] : storedFilesOf(item),
        picture: item?.attachments[0],
      }).toMatchObject({
        again: read,
        files: [`${uuid(51)}.png`, `${uuid(52)}.json`, `${uuid(50)}.png`],
        picture: {
          image: { ...base, file: `${uuid(51)}.png` },
          scene: { base, file: `${uuid(52)}.json` },
        },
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
        links: [],
        sectionId: uuid(1),
        steps: [],
        text: "Chairs",
        via: "typed",
        windows: [],
      },
    ],
    schemaVersion: 5,
    sections: [{ id: uuid(1), name: "Inbox" }],
  });

describe("attachments on an entry", () => {
  /** A shelf as a version 3 build wrote it: every field spelled out, pretty-printed. */
  const v3Text = `${JSON.stringify(v3, null, 2)}\n`;

  it("reads a version 3 shelf as version 5, a selection as captured as it stands, and keeps every file it names", () => {
    const doc = parseShelfDocument(v3Text);

    expect({
      captured: doc?.items
        .filter((item) => item.via === "typed" || item.via === "selection")
        .map((item) => item.captured),
      version: doc?.schemaVersion,
    }).toStrictEqual({
      captured: v3.items.flatMap((item) =>
        item.kind === "text"
          ? [item.via === "selection" ? item.text : null]
          : []
      ),
      version: 5,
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

  it(`holds at most ${ATTACHMENTS_KEPT_MAX}, each id once, and only files the app named`, () => {
    const full = Array.from({ length: ATTACHMENTS_KEPT_MAX }, (_, at) =>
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

    expect(doc?.schemaVersion).toBe(5);
    expect(doc?.items).toMatchObject([
      {
        attachments: [
          {
            display: "Built-in Retina Display",
            pins: [{ x: 480, y: 300 }],
          },
        ],
        color: "blue",
        description: "",
        due: null,
        steps: [],
        text: "The button",
        windows: [],
      },
      { attachments: [{ pins: [] }], done: true, text: "" },
      {
        attachments: [{ file: { name: "notes.txt" } }],
        text: "read later",
      },
    ]);
    expect(doc?.items[0]?.attachments[0]).not.toHaveProperty("pin");
    expect(ShelfDocSchema.safeParse(doc).success).toBeTruthy();
  });

  it("reads its own output back unchanged", () => {
    const doc = parseShelfDocument(JSON.stringify(secondFormat));
    const again = parseShelfDocument(JSON.stringify(doc));

    expect(again).toStrictEqual(doc);
  });
});

/** The ids and files in fixtures/shelf-v4.json. */
const u4 = (n: number) => `5e0a7c3d-2b1f-4c8e-9d6a-1f2e3d4c5${n}`;

const png4 = (n: number) => ({
  file: `${u4(n)}.png`,
  heightPx: 600,
  pixelsPerDip: 2,
  widthPx: 960,
});

type ItemV4 = (typeof v4.items)[number];

const STORED_NAME = /[0-9a-f-]{36}\.[a-z0-9]{1,8}/gu;

/** Every file a stored entry names, each once, in order. */
const namedIn = (item: ItemV4): readonly string[] =>
  [...new Set(JSON.stringify(item).match(STORED_NAME))].toSorted();

const rawV4 = (n: number): ItemV4 => {
  const found = v4.items.find((item) => item.id === u4(n));

  if (found === undefined) {
    throw new Error(`no entry ${n}`);
  }

  return found;
};

/** What every entry keeps as it was: where it sits, when it came, its colour, context and metadata. */
const keptOf = (n: number) => {
  const { color, context, createdAt, description, done, due, id } = rawV4(n);
  const { sectionId, steps, windows } = rawV4(n);

  return {
    color,
    context,
    createdAt,
    description,
    done,
    due,
    id,
    sectionId,
    steps,
    windows,
  };
};

/** An image's own picture as its first attachment: its id, added when the entry was. */
const ownPicture = (
  n: number,
  fields: Partial<z.input<typeof AttachedImageSchema>>
) => ({
  addedAt: rawV4(n).createdAt,
  id: u4(n),
  image: png4(n + 100),
  kind: "image",
  pins: [],
  ...fields,
});

const WORDLESS = { captured: null, html: null, links: [], text: "" };

const worded = (text: string) => ({
  captured: text,
  html: null,
  links: [],
  text,
});

describe("migration to version 5: every entry is words plus attachments", () => {
  const v4Text = `${JSON.stringify(v4, null, 2)}\n`;
  const migrated = parseShelfDocument(v4Text);

  const read = (n: number) => migrated?.items.find((item) => item.id === u4(n));

  it("reads a version 4 shelf as version 5, an image's or file's own picture or file first among its attachments, its title and caption as its words", () => {
    const title = "T".repeat(300);
    const caption = "c".repeat(20_000);

    expect(migrated?.schemaVersion).toBe(5);
    expect(
      [201, 202, 203, 204, 215, 206, 207, 208, 209, 220, 221, 222, 223].map(
        read
      )
    ).toStrictEqual([
      {
        ...keptOf(201),
        ...worded("Login screen\nSpacing and the error text"),
        attachments: [
          ownPicture(201, {
            name: "Screenshot",
            pins: [
              { label: "Too close", x: 10, y: 20 },
              { x: 30, y: 40 },
            ],
          }),
        ],
        via: "screenshot",
      },
      {
        ...keptOf(202),
        ...WORDLESS,
        attachments: [
          ownPicture(202, { extension: ".PNG", name: "floor-plan" }),
        ],
        via: "file",
      },
      {
        ...keptOf(203),
        ...worded("Check the total"),
        attachments: [
          {
            addedAt: rawV4(203).createdAt,
            file: {
              bytes: 52_000,
              name: "Offer 2026-114.pdf",
              stored: `${u4(303)}.pdf`,
            },
            id: u4(203),
            kind: "file",
            origin: "/Users/someone/Quotes/Offer 2026-114.pdf",
          },
        ],
        via: "file",
      },
      {
        ...keptOf(204),
        ...worded("Budget for Friday"),
        attachments: [
          {
            addedAt: rawV4(204).createdAt,
            file: {
              bytes: 8000,
              name: "budget.xlsx",
              stored: `${u4(304)}.xlsx`,
            },
            id: u4(204),
            kind: "file",
          },
        ],
        via: "file",
      },
      {
        ...keptOf(215),
        ...worded("Every page of the offer"),
        attachments: [
          ownPicture(215, { id: u4(211), name: "Screenshot" }),
          ...rawV4(215).attachments,
        ],
        via: "screenshot",
      },
      {
        ...keptOf(206),
        ...worded("Read the attached quote"),
        attachments: rawV4(206).attachments,
        captured: null,
        via: "typed",
      },
      {
        ...keptOf(207),
        ...worded("Quote"),
        attachments: rawV4(207).attachments,
        captured: null,
        via: "typed",
      },
      {
        ...keptOf(208),
        ...worded("*a*\n# x\n1. y"),
        attachments: [ownPicture(208, { name: "Pasted image" })],
        via: "paste",
      },
      {
        ...keptOf(209),
        ...WORDLESS,
        attachments: [
          ownPicture(209, {
            name: "Drawing",
            scene: { base: png4(310), file: `${u4(311)}.json` },
          }),
        ],
        via: "drawing",
      },
      {
        ...keptOf(220),
        ...WORDLESS,
        attachments: [
          ownPicture(220, {
            display: "DELL U2720Q",
            name: "Screen area",
            pins: [{ x: 100, y: 100 }],
          }),
        ],
        via: "area",
      },
      {
        ...keptOf(221),
        ...worded(`${title}\n${caption}`),
        attachments: [ownPicture(221, { name: "Screenshot" })],
        via: "screenshot",
      },
      {
        ...keptOf(222),
        ...WORDLESS,
        attachments: [ownPicture(222, { name: "Screenshot" })],
        via: "screenshot",
      },
      {
        ...keptOf(223),
        ...worded("   "),
        attachments: [],
        captured: null,
        via: "typed",
      },
    ]);
  });

  it("keeps every file each entry names: its picture, the marks and the picture under them, its file, its windows' pictures and every attachment's", () => {
    expect(
      migrated?.items.map((item) => [...storedFilesOf(item)].toSorted())
    ).toStrictEqual(v4.items.map(namedIn));
    expect(read(215)?.attachments).toHaveLength(13);
  });

  it("gives an image's or file's own attachment the entry's id while it is free, else the first free id that differs from it in its last digit, and every attachment of an entry an id of its own", () => {
    const ids = migrated?.items.map((item) =>
      item.attachments.map((attachment) => attachment.id)
    );

    expect({
      distinct: ids?.every((list) => new Set(list).size === list.length),
      first: ids?.map((list) => list[0] ?? null),
    }).toStrictEqual({
      distinct: true,
      first: [
        u4(201),
        u4(202),
        u4(203),
        u4(204),
        u4(211),
        u4(206),
        rawV4(207).attachments[0]?.id,
        u4(208),
        u4(209),
        u4(220),
        u4(221),
        u4(222),
        null,
      ],
    });
  });

  it("keeps an archived image, file and note archived through the move to version 5, with the date, the section name and the custom colour", () => {
    const doc = parseShelfDocument(JSON.stringify(v4Archived));

    expect(
      doc?.items.map((item) => [
        item.via,
        item.archivedAt ?? null,
        item.archivedFrom ?? null,
        item.archivedSectionGone ?? false,
        item.customColor ?? null,
      ])
    ).toStrictEqual([
      ["typed", null, null, false, null],
      ["typed", "2026-11-26T16:05:00.000Z", "Work", false, "#e53e3e"],
      ["screenshot", "2026-11-27T09:00:00.000Z", "Inbox", false, "#3182ce"],
      ["file", "2026-11-25T17:45:00.000Z", "Old project", true, null],
    ]);
  });

  it("reads the same file the same way every time, as a shelf this build saves and reads back as it was", () => {
    expect({
      again: parseShelfDocument(v4Text),
      saved: ShelfDocSchema.safeParse(migrated).success,
      savedAndRead: parseShelfDocument(JSON.stringify(migrated)),
    }).toStrictEqual({ again: migrated, saved: true, savedAndRead: migrated });
  });

  it("reads every older format as a version 5 shelf it can save, a first-format note of spaces as it was", () => {
    const first = {
      activeSectionId: uuid(1),
      items: [
        {
          createdAt: "2026-10-22T17:35:59.435Z",
          done: false,
          id: uuid(20),
          kind: "text",
          sectionId: uuid(1),
          text: "   ",
          via: "typed",
        },
      ],
      schemaVersion: 1,
      sections: [{ id: uuid(1), name: "Inbox" }],
    };

    const docs = [JSON.stringify(first), `${JSON.stringify(v3)}\n`, v4Text].map(
      parseShelfDocument
    );

    expect(docs[0]?.items[0]).toMatchObject({ text: "   " });
    expect({
      read: docs.map((doc) => doc?.schemaVersion),
      saved: docs.map((doc) => ShelfDocSchema.safeParse(doc).success),
      savedAndRead: docs.map((doc) => parseShelfDocument(JSON.stringify(doc))),
    }).toStrictEqual({
      read: [5, 5, 5],
      saved: [true, true, true],
      savedAndRead: docs,
    });
  });

  it("copies a caption that reads as Markdown as the same text it was", () => {
    const item = read(208);

    expect(item === undefined ? null : copiedNote(item)).toStrictEqual({
      html: null,
      text: "*a*\n# x\n1. y",
    });
  });
});

/** Ids and files of the entries fixtures/entries.ts builds. */
const zero = (n: number): string =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const ZERO_PICTURE = {
  file: `${zero(50)}.png`,
  heightPx: 600,
  pixelsPerDip: 2,
  widthPx: 960,
};

const zeroFile = (n: number, id = zero(400 + n)) => ({
  addedAt: "2026-11-20T10:00:00.000Z",
  file: { bytes: 3, name: `File ${n}.pdf`, stored: `${zero(300 + n)}.pdf` },
  id,
  kind: "file" as const,
});

describe(entryWords, () => {
  it("joins a title over a caption, each kept as it was written", () => {
    expect([
      entryWords(null, "", "Screenshot"),
      entryWords(null, "  Spacing  ", "Screenshot"),
      entryWords("Login", "", "Screenshot"),
      entryWords("Login", "Spacing\nthe button", "Screenshot"),
      entryWords("Login", "Login", "Screenshot"),
    ]).toStrictEqual([
      "",
      "  Spacing  ",
      "Login",
      "Login\nSpacing\nthe button",
      "Login",
    ]);
  });

  it("counts a blank title, a blank caption and a title that only repeats the picture's or file's name as none", () => {
    expect([
      entryWords("   ", "Spacing", "Screenshot"),
      entryWords("floor-plan", "", "floor-plan"),
      entryWords("floor-plan", "Level 3", "floor-plan"),
      entryWords("Plan", " \n ", "plan.pdf"),
    ]).toStrictEqual(["Spacing", "", "Level 3", "Plan"]);
  });

  it("keeps the longest title and caption whole", () => {
    const words = entryWords("t".repeat(300), "c".repeat(20_000), "Screenshot");

    expect(words).toHaveLength(20_301);
  });
});

const taken = (...all: string[]) => all.map((one) => ({ id: one }));

describe(ownAttachmentId, () => {
  const id = ItemIdSchema.parse(zero(5));

  it("is the entry's own id while no attachment has it", () => {
    expect(ownAttachmentId({ attachments: [], id })).toBe(id);
  });

  it("is the first free id that differs in its last digit when an attachment has the entry's id", () => {
    expect([
      ownAttachmentId({ attachments: taken(id), id }),
      ownAttachmentId({
        attachments: taken(
          id,
          "00000000-0000-4000-8000-000000000000",
          "00000000-0000-4000-8000-000000000001"
        ),
        id,
      }),
    ]).toStrictEqual([
      "00000000-0000-4000-8000-000000000000",
      "00000000-0000-4000-8000-000000000002",
    ]);
  });

  it("gives a full image whose attachment shares its id an id no attachment has", () => {
    const full = pictureEntry({
      attachments: [
        zeroFile(0, zero(1)),
        ...Array.from({ length: 11 }, (_, n) => zeroFile(n + 1)),
      ],
    });

    const all = full.attachments.map((attachment) => attachment.id);

    expect({
      distinct: new Set(all).size,
      own: all[0],
    }).toStrictEqual({
      distinct: 13,
      own: AttachmentIdSchema.parse("00000000-0000-4000-8000-000000000000"),
    });
  });
});

describe(upgradeItemV4, () => {
  it("puts an image's own picture and a file entry's own file first among their attachments, under their own id, and keeps a note's as they are", () => {
    const shot = pictureEntry({
      attachments: [zeroFile(1)],
      fileName: "floor plan",
      extension: ".PNG",
      pins: [{ label: "Door", x: 1, y: 2 }],
      scene: { base: null, file: `${zero(70)}.json` },
      source: "Studio Display",
    });

    const plan = fileEntry({ origin: "/Users/someone/Plans/plan.pdf" });

    expect({
      file: plan.attachments,
      image: shot.attachments,
      note: textEntry({ attachments: [zeroFile(2)] }).attachments,
    }).toStrictEqual({
      file: [
        {
          addedAt: "2026-11-05T10:00:00.000Z",
          file: { bytes: 10, name: "plan.pdf", stored: `${zero(60)}.pdf` },
          id: zero(1),
          kind: "file",
          origin: "/Users/someone/Plans/plan.pdf",
        },
      ],
      image: [
        {
          addedAt: "2026-11-05T10:00:00.000Z",
          display: "Studio Display",
          extension: ".PNG",
          id: zero(1),
          image: ZERO_PICTURE,
          kind: "image",
          name: "floor plan",
          pins: [{ label: "Door", x: 1, y: 2 }],
          scene: { base: null, file: `${zero(70)}.json` },
        },
        zeroFile(1),
      ],
      note: [zeroFile(2)],
    });
  });

  it("names an image's own picture by how it came, and leaves out what it doesn't have", () => {
    expect(pictureEntry({ via: "area" }).attachments[0]).toStrictEqual({
      addedAt: "2026-11-05T10:00:00.000Z",
      id: zero(1),
      image: ZERO_PICTURE,
      kind: "image",
      name: "Screen area",
      pins: [],
    });
  });

  it("reads a file, and a picture added from a file, as come from a file", () => {
    expect([
      textEntry().via,
      textEntry({ via: "selection" }).via,
      pictureEntry({ via: "drawing" }).via,
      pictureEntry({ fileName: "floor plan", via: "paste" }).via,
      fileEntry().via,
    ]).toStrictEqual(["typed", "selection", "drawing", "file", "file"]);
  });
});

describe("a version 4 file entry's origin", () => {
  /** A file entry as a shelf saved before origins kept it. */
  const OLD = {
    attachments: [],
    color: null,
    context: null,
    createdAt: "2026-10-22T10:00:00.000Z",
    description: "",
    done: false,
    due: null,
    file: { bytes: 10, name: "a.pdf", stored: `${uuid(70)}.pdf` },
    id: uuid(71),
    kind: "file",
    note: "",
    sectionId: uuid(1),
    steps: [],
    title: null,
    windows: [],
  };

  it("reads a file entry from before origins as it was", () => {
    expect(FileItemV4Schema.parse(OLD)).toStrictEqual(OLD);
  });

  it.each([
    ["a relative path", "Projects/a.pdf"],
    ["a path longer than the shelf keeps", `/${"a".repeat(5000)}`],
    ["a number", 42],
  ])("drops an origin that reads odd, keeping the file: %s", (_, odd) => {
    const { origin, ...rest } = FileItemV4Schema.parse({ ...OLD, origin: odd });

    expect(origin).toBeUndefined();
    expect(rest).toStrictEqual(OLD);
  });
});
