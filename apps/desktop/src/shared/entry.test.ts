import { describe, expect, it } from "vite-plus/test";

import {
  attachmentIn,
  cameAsPicture,
  entryName,
  hasWords,
  leadAttachment,
  openTarget,
  SECOND_LINE,
} from "./entry";
import { fileEntry, pictureEntry, textEntry } from "./fixtures/entries";
import { AttachmentIdSchema } from "./shelf";
import type { ShelfItem } from "./shelf";

const uuid = (n: number): string =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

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

describe(attachmentIn, () => {
  it("finds an entry's attachment by its id, an older image's own picture too", () => {
    const shot = pictureEntry({ attachments: [attachedFile(1)] });

    expect({
      count: [shot.attachments.length, textEntry().attachments.length],
      own: attachmentIn(shot, AttachmentIdSchema.parse(uuid(1)))?.kind,
      unknown: attachmentIn(shot, AttachmentIdSchema.parse(uuid(9))),
    }).toStrictEqual({ count: [2, 0], own: "image", unknown: null });
  });
});

describe("an entry's words and name", () => {
  it("names an entry by its words, else its first attachment, else how it came", () => {
    expect([
      entryName(textEntry()),
      entryName(pictureEntry({ note: "Spacing", title: "Login" })),
      entryName(pictureEntry()),
      entryName(pictureEntry({ fileName: "floor plan", title: "floor plan" })),
      entryName(fileEntry()),
      entryName(fileEntry({ title: "Plan" })),
      entryName(textEntry({ text: "   " })),
      entryName(textEntry({ attachments: [attachedFile(1)], text: "   " })),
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
      hasWords(textEntry({ text: "   " })),
      hasWords(fileEntry({ title: "plan.pdf" })),
      hasWords(pictureEntry({ note: "Spacing" })),
    ]).toStrictEqual([false, false, true]);
  });
});

describe("how an entry came, and what ⌘O does", () => {
  it("leads with the first picture, else the first attachment", () => {
    const picture = attachedPicture(1);

    expect([
      leadAttachment(textEntry())?.id,
      leadAttachment(textEntry({ attachments: [attachedFile(1), picture] }))
        ?.id,
      leadAttachment(textEntry({ attachments: [attachedFile(1)] }))?.id,
      leadAttachment(fileEntry({ attachments: [picture] }))?.id,
      leadAttachment(pictureEntry({ attachments: [picture] }))?.id,
    ]).toStrictEqual([undefined, picture.id, uuid(401), picture.id, uuid(1)]);
  });

  it("knows every image as come as a picture, and no note or file", () => {
    const picture = attachedPicture(1);

    expect([
      cameAsPicture(pictureEntry()),
      cameAsPicture(pictureEntry({ fileName: "floor plan" })),
      cameAsPicture(pictureEntry({ via: "drawing" })),
      cameAsPicture(textEntry({ attachments: [picture] })),
      cameAsPicture(fileEntry({ attachments: [picture] })),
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
      openTarget(pictureEntry({ context: page })),
      openTarget(textEntry({ context: page, attachments: [picture] })),
      openTarget(textEntry({ attachments: [picture] })),
      openTarget(fileEntry({ attachments: [picture] })),
      openTarget(fileEntry()),
      openTarget(textEntry()),
    ]).toStrictEqual([
      { attachmentId: uuid(1), kind: "annotate" },
      { app: null, kind: "source" },
      { attachmentId: picture.id, kind: "annotate" },
      { attachmentId: picture.id, kind: "annotate" },
      null,
      null,
    ]);
  });

  it("opens a ChatGPT entry kept by its title alone, elsewhere than macOS, only while chats are looked up, and annotates its picture when they aren't", () => {
    const picture = attachedPicture(1);

    const chat = {
      app: "ChatGPT",
      appLink: null,
      code: null,
      title: "Chat",
      url: null,
    };

    expect([
      openTarget(textEntry({ context: chat }), false, true),
      openTarget(textEntry({ context: chat }), false, false),
      openTarget(
        textEntry({ attachments: [picture], context: chat }),
        false,
        false
      ),
    ]).toStrictEqual([
      { app: "ChatGPT", kind: "source" },
      null,
      { attachmentId: picture.id, kind: "annotate" },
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
    SECOND_LINE[item.via](item, now, home)
      .map((part) => (part.searched ? `[${part.text}]` : part.text))
      .join(" · ");

  it("says what a row said before, for every kind of entry", () => {
    expect([
      shown(textEntry()),
      shown(textEntry({ via: "selection" })),
      shown(textEntry({ windows: [windowRef(1), windowRef(2)] })),
      shown(
        textEntry({ windows: [{ ...windowRef(1), app: null, title: null }] })
      ),
      shown(
        fileEntry({
          file: {
            bytes: 2_480_000,
            name: "plan.pdf",
            stored: `${uuid(60)}.pdf`,
          },
        })
      ),
      shown(fileEntry({ title: "Floor plan" })),
      shown(pictureEntry({ source: "Built-in Display", title: "Login" })),
      shown(pictureEntry({ note: "The button", via: "drawing" })),
      shown(pictureEntry({ source: "Studio Display" })),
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
    expect(shown(pictureEntry({ via: "paste" }))).not.toBe("Pasted image");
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
        cut: SECOND_LINE.file(
          fileEntry({ origin, title: "Plan" }),
          now,
          home
        ).map((part) => part.cut ?? "end"),
        lines: [
          shown(fileEntry({ origin }), home),
          shown(fileEntry({ origin, title: "Floor plan" }), home),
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
      shown(fileEntry({ note: "Level 3" })),
      shown(pictureEntry({ fileName: "floor plan", title: "floor plan" })),
      shown(pictureEntry({ fileName: "floor plan", note: "Level 3" })),
    ]).toStrictEqual([
      "[plan.pdf] · 10 bytes",
      "Picture",
      "[floor plan] · Picture",
    ]);
  });

  it("says what a note says once the picture or file an entry came with is gone", () => {
    expect([
      shown(textEntry({ text: "Words", via: "typed" })),
      SECOND_LINE.screenshot(textEntry(), now, null).map((part) => part.text),
      SECOND_LINE.file(textEntry({ via: "selection" }), now, null).map(
        (part) => part.text
      ),
    ]).toStrictEqual(["Note", ["Note"], ["Selection"]]);
  });
});
