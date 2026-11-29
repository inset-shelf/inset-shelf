import { describe, expect, it } from "vite-plus/test";
import type { z } from "zod";

import {
  attachmentCount,
  attachmentIn,
  cameAsPicture,
  entryAttachments,
  entryName,
  entryWords,
  hasWords,
  leadAttachment,
  openTarget,
  ownAttachmentId,
  SECOND_LINE,
  viaOf,
} from "./entry";
import {
  AttachmentIdSchema,
  FileItemSchema,
  ImageItemSchema,
  ItemIdSchema,
  TextItemSchema,
} from "./shelf";
import type { ShelfItem } from "./shelf";

const uuid = (n: number): string =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const BASE = {
  attachments: [],
  color: null,
  context: null,
  createdAt: "2026-11-05T10:00:00.000Z",
  description: "",
  done: false,
  due: null,
  id: uuid(1),
  sectionId: uuid(2),
  steps: [],
  windows: [],
};

const text = (fields: Partial<z.input<typeof TextItemSchema>> = {}) =>
  TextItemSchema.parse({
    ...BASE,
    kind: "text",
    text: "Call Marco",
    via: "typed",
    ...fields,
  });

const image = (fields: Partial<z.input<typeof ImageItemSchema>> = {}) =>
  ImageItemSchema.parse({
    ...BASE,
    image: {
      file: `${uuid(50)}.png`,
      heightPx: 600,
      pixelsPerDip: 2,
      widthPx: 960,
    },
    kind: "image",
    note: "",
    pins: [],
    source: null,
    title: null,
    via: "screenshot",
    ...fields,
  });

const file = (fields: Partial<z.input<typeof FileItemSchema>> = {}) =>
  FileItemSchema.parse({
    ...BASE,
    file: { bytes: 10, name: "plan.pdf", stored: `${uuid(60)}.pdf` },
    kind: "file",
    note: "",
    title: null,
    ...fields,
  });

const attachedFile = (n: number, id = uuid(400 + n)) => ({
  addedAt: "2026-11-20T10:00:00.000Z",
  file: { bytes: 3, name: `File ${n}.pdf`, stored: `${uuid(300 + n)}.pdf` },
  id,
  kind: "file" as const,
});

const attachedPicture = (n: number) => ({
  addedAt: "2026-11-20T10:00:00.000Z",
  id: uuid(500 + n),
  image: {
    file: `${uuid(600 + n)}.png`,
    heightPx: 10,
    pixelsPerDip: 1,
    widthPx: 10,
  },
  kind: "image" as const,
  name: `Picture ${n}`,
  pins: [],
});

const ids = (item: ShelfItem) =>
  entryAttachments(item).map((attachment) => attachment.id);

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
  const id = ItemIdSchema.parse("00000000-0000-4000-8000-000000000005");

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
    const full = image({
      attachments: [
        attachedFile(0, uuid(1)),
        ...Array.from({ length: 11 }, (_, n) => attachedFile(n + 1)),
      ],
    });

    const all = ids(full);

    expect({
      distinct: new Set(all).size,
      own: all[0],
    }).toStrictEqual({
      distinct: 13,
      own: AttachmentIdSchema.parse("00000000-0000-4000-8000-000000000000"),
    });
  });
});

describe(entryAttachments, () => {
  it("reads an image's own picture and a file entry's own file as their first attachment, under their own id, and a note's as they are", () => {
    const shot = image({
      attachments: [attachedFile(1)],
      fileName: "floor plan",
      extension: ".PNG",
      pins: [{ label: "Door", x: 1, y: 2 }],
      scene: { base: null, file: `${uuid(70)}.json` },
      source: "Studio Display",
    });

    const plan = file({ origin: "/Users/someone/Plans/plan.pdf" });

    expect({
      file: entryAttachments(plan),
      image: entryAttachments(shot),
      note: entryAttachments(text({ attachments: [attachedFile(2)] })),
    }).toStrictEqual({
      file: [
        {
          addedAt: BASE.createdAt,
          file: plan.file,
          id: uuid(1),
          kind: "file",
          origin: "/Users/someone/Plans/plan.pdf",
        },
      ],
      image: [
        {
          addedAt: BASE.createdAt,
          display: "Studio Display",
          extension: ".PNG",
          id: uuid(1),
          image: shot.image,
          kind: "image",
          name: "floor plan",
          pins: [{ label: "Door", x: 1, y: 2 }],
          scene: { base: null, file: `${uuid(70)}.json` },
        },
        attachedFile(1),
      ],
      note: [attachedFile(2)],
    });
  });

  it("names an image's own picture by how it came, and leaves out what it doesn't have", () => {
    expect(entryAttachments(image({ via: "area" }))[0]).toStrictEqual({
      addedAt: BASE.createdAt,
      id: uuid(1),
      image: image().image,
      kind: "image",
      name: "Screen area",
      pins: [],
    });
  });

  it("finds and counts an entry's own picture with its attachments", () => {
    const shot = image({ attachments: [attachedFile(1)] });

    expect({
      count: [attachmentCount(shot), attachmentCount(text())],
      own: attachmentIn(shot, AttachmentIdSchema.parse(uuid(1)))?.kind,
      unknown: attachmentIn(shot, AttachmentIdSchema.parse(uuid(9))),
    }).toStrictEqual({ count: [2, 0], own: "image", unknown: null });
  });
});

describe("an entry's words and name", () => {
  it("names an entry by its words, else its first attachment, else how it came", () => {
    expect([
      entryName(text()),
      entryName(image({ note: "Spacing", title: "Login" })),
      entryName(image()),
      entryName(image({ fileName: "floor plan", title: "floor plan" })),
      entryName(file()),
      entryName(file({ title: "Plan" })),
      entryName(text({ text: "   " })),
      entryName(text({ attachments: [attachedFile(1)], text: "   " })),
    ]).toStrictEqual([
      "Call Marco",
      "Login\nSpacing",
      "Screenshot",
      "floor plan",
      "plan.pdf",
      "Plan",
      "Note",
      "File 1.pdf",
    ]);
  });

  it("finds no words in a title that repeats a file's name or in words that are only spaces", () => {
    expect([
      hasWords(text({ text: "   " })),
      hasWords(file({ title: "plan.pdf" })),
      hasWords(image({ note: "Spacing" })),
    ]).toStrictEqual([false, false, true]);
  });
});

describe("how an entry came, and what ⌘O does", () => {
  it("reads a file, and a picture added from a file, as come from a file", () => {
    expect([
      viaOf(text()),
      viaOf(text({ via: "selection" })),
      viaOf(image({ via: "drawing" })),
      viaOf(image({ fileName: "floor plan", via: "paste" })),
      viaOf(file()),
    ]).toStrictEqual(["typed", "selection", "drawing", "file", "file"]);
  });

  it("leads with the first picture, else the first attachment", () => {
    const picture = attachedPicture(1);

    expect([
      leadAttachment(text())?.id,
      leadAttachment(text({ attachments: [attachedFile(1), picture] }))?.id,
      leadAttachment(text({ attachments: [attachedFile(1)] }))?.id,
      leadAttachment(file({ attachments: [picture] }))?.id,
      leadAttachment(image({ attachments: [picture] }))?.id,
    ]).toStrictEqual([undefined, picture.id, uuid(401), picture.id, uuid(1)]);
  });

  it("knows every image as come as a picture, and no note or file", () => {
    const picture = attachedPicture(1);

    expect([
      cameAsPicture(image()),
      cameAsPicture(image({ fileName: "floor plan" })),
      cameAsPicture(image({ via: "drawing" })),
      cameAsPicture(text({ attachments: [picture] })),
      cameAsPicture(file({ attachments: [picture] })),
    ]).toStrictEqual([true, true, true, false, false]);
  });

  it("annotates a picture first, then opens where an entry came from, then annotates its first picture", () => {
    const picture = attachedPicture(1);

    const page = {
      app: "Safari",
      appLink: null,
      code: null,
      title: "Docs",
      url: "https://example.com/",
    };

    expect([
      openTarget(image({ context: page })),
      openTarget(text({ context: page, attachments: [picture] })),
      openTarget(text({ attachments: [picture] })),
      openTarget(file({ attachments: [picture] })),
      openTarget(file()),
      openTarget(text()),
    ]).toStrictEqual([
      { attachmentId: uuid(1), kind: "annotate" },
      { app: null, kind: "source" },
      { attachmentId: picture.id, kind: "annotate" },
      { attachmentId: picture.id, kind: "annotate" },
      null,
      null,
    ]);
  });
});

const windowRef = (n: number) => ({
  app: "Safari",
  appPath: null,
  capturedAt: "2026-11-05T10:00:00.000Z",
  description: "",
  document: null,
  id: uuid(100 + n),
  thumb: null,
  title: `Window ${n}`,
  url: null,
});

describe("a row's second line, by how the entry came", () => {
  const now = new Date("2026-11-05T12:00:00.000Z");

  /** The line as it shows, the parts a search marks in brackets. */
  const shown = (item: ShelfItem, home: string | null = null): string =>
    SECOND_LINE[viaOf(item)](item, now, home)
      .map((part) => (part.searched ? `[${part.text}]` : part.text))
      .join(" · ");

  it("says what a row said before, for every kind of entry", () => {
    expect([
      shown(text()),
      shown(text({ via: "selection" })),
      shown(text({ windows: [windowRef(1), windowRef(2)] })),
      shown(text({ windows: [{ ...windowRef(1), app: null, title: null }] })),
      shown(
        file({
          file: {
            bytes: 2_480_000,
            name: "plan.pdf",
            stored: `${uuid(60)}.pdf`,
          },
        })
      ),
      shown(file({ title: "Floor plan" })),
      shown(image({ source: "Built-in Display", title: "Login" })),
      shown(image({ note: "The button", via: "drawing" })),
      shown(image({ source: "Studio Display" })),
    ]).toStrictEqual([
      "Note",
      "Selection",
      "[Safari]",
      "Linked window",
      "2.5 MB",
      "[plan.pdf] · 10 bytes",
      "Screenshot · [Built-in Display]",
      "Drawing",
      "[Studio Display]",
    ]);
  });

  it("gives an untitled picture with no display the time it was added", () => {
    expect(shown(image({ via: "paste" }))).not.toBe("Pasted image");
  });

  it.each([
    [
      "/Users/someone/Projects/Office move/plan.pdf",
      "/Users/someone",
      "~/Projects/Office move",
    ],
    [
      "C:\\Users\\someone\\Documents\\plan.pdf",
      "C:\\Users\\someone",
      "~\\Documents",
    ],
  ])(
    "says the folder %s came from, from home, before its size, and cuts only it at its start",
    (origin, home, folder) => {
      expect({
        cut: SECOND_LINE.file(file({ origin, title: "Plan" }), now, home).map(
          (part) => part.cut ?? "end"
        ),
        lines: [
          shown(file({ origin }), home),
          shown(file({ origin, title: "Floor plan" }), home),
        ],
      }).toStrictEqual({
        cut: ["end", "start", "end"],
        lines: [
          `[${folder}] · 10 bytes`,
          `[plan.pdf] · [${folder}] · 10 bytes`,
        ],
      });
    }
  );

  it("names a captioned file on its second line, as its caption takes the first, and calls a picture added from a file a picture", () => {
    expect([
      shown(file({ note: "Level 3" })),
      shown(image({ fileName: "floor plan", title: "floor plan" })),
      shown(image({ fileName: "floor plan", note: "Level 3" })),
    ]).toStrictEqual([
      "[plan.pdf] · 10 bytes",
      "Picture",
      "[floor plan] · Picture",
    ]);
  });

  it("says what a note says once the picture or file an entry came with is gone", () => {
    expect([
      shown(text({ text: "Words", via: "typed" })),
      SECOND_LINE.screenshot(text(), now, null).map((part) => part.text),
      SECOND_LINE.file(text({ via: "selection" }), now, null).map(
        (part) => part.text
      ),
    ]).toStrictEqual(["Note", ["Note"], ["Selection"]]);
  });
});
