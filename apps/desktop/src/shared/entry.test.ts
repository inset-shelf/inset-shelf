import { describe, expect, it } from "vite-plus/test";

import {
  attachmentIn,
  cameAsPicture,
  entryName,
  hasWords,
  leadAttachment,
  openTarget,
} from "./entry";
import { fileEntry, pictureEntry, textEntry } from "./fixtures/entries";
import { AttachmentIdSchema } from "./shelf";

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
