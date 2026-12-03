import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { isSafeFileName } from "@shared/local-path";
import { AttachmentIdSchema } from "@shared/shelf";
import type { AttachedImage, Attachment } from "@shared/shelf";
import { describe, expect, it } from "vite-plus/test";

import { attachedFileName } from "./export-name";
import { nameRoomIn } from "./name-fit";

const ID = AttachmentIdSchema.parse("00000000-0000-4000-8000-000000000001");

const picture = (name: string): AttachedImage => ({
  addedAt: "2026-12-01T10:00:00.000Z",
  id: ID,
  image: {
    file: "00000000-0000-4000-8000-000000000002.png",
    heightPx: 10,
    pixelsPerDip: 2,
    widthPx: 40,
  },
  kind: "image",
  name,
  pins: [],
});

const attachedFile = (name: string): Attachment => ({
  addedAt: "2026-12-01T10:00:00.000Z",
  file: {
    bytes: 3,
    name,
    stored: "00000000-0000-4000-8000-000000000003.pdf",
  },
  id: ID,
  kind: "file",
});

/** A dragged copy's folder on Windows, under a user name of the longest length Windows gives one: 134 characters, which leave a name 124. */
const WINDOWS_DRAGS = path.win32.join(
  "C:\\Users",
  "u".repeat(20),
  String.raw`AppData\Local\Temp\Inset Shelf`,
  "00000000-0000-4000-8000-000000000004",
  ID
);

/** The staged copy's whole path, as Windows counts it against the 259 characters it gives one. */
const stagedIn = (folder: string, name: string): number =>
  path.win32.join(folder, name).length;

/** A picture's name Windows keeps for a device, which with ".png" is the longest a folder takes: 255 bytes. */
const DEVICE = `con.${"a".repeat(247)}`;

describe(attachedFileName, () => {
  it("names a picture's file after the picture, as a PNG", () => {
    expect(attachedFileName(picture("Floor plan v2"))).toBe(
      "Floor plan v2.png"
    );
  });

  it("keeps how the picture's own PNG spelled its extension", () => {
    expect(
      attachedFileName({ ...picture("Floor plan v2"), extension: ".PNG" })
    ).toBe("Floor plan v2.PNG");
  });

  it("replaces the characters of a name macOS takes and Windows can't save a file under", () => {
    expect(attachedFileName(picture("Floor plan: v2?"))).toBe(
      "Floor plan- v2-.png"
    );
  });

  it.each([
    "Floor plan: v2?",
    'Is a/b: "ok"?\u0007...',
    '<>:"/\\|?*',
    "tab\there\u007F",
    "NUL",
    "con",
    "COM1 ",
    "aux.backup",
    "\u0001\u0002",
  ])(
    "names the file of a picture called %j so macOS and Windows both save it",
    (name) => {
      expect(attachedFileName(picture(name))).toSatisfy(isSafeFileName);
    }
  );

  it.each([
    [
      "a device name of the longest length",
      DEVICE,
      `_con.${"a".repeat(246)}.png`,
    ],
    ["255 letters", "a".repeat(255), `${"a".repeat(251)}.png`],
    [
      "accented letters past the limit",
      "é".repeat(200),
      `${"é".repeat(125)}.png`,
    ],
    [
      "a family that would be cut in two",
      `${"b".repeat(240)}👨‍👩‍👧`,
      `${"b".repeat(240)}.png`,
    ],
    [
      "a device name once its only other letter is cut",
      `con${" ".repeat(250)}x`,
      `_con${" ".repeat(247)}.png`,
    ],
  ])(
    "fits the file of a picture named with %s in the 255 bytes a folder gives a name, cut at a whole character with its extension whole",
    (_, name, file) => {
      expect(attachedFileName(picture(name))).toBe(file);
      expect(Buffer.byteLength(file)).toBeLessThanOrEqual(255);
      expect(file).toSatisfy(isSafeFileName);
    }
  );

  it("keeps the PNG's own spelling of its extension whole on a device name of the longest length", () => {
    expect(attachedFileName({ ...picture(DEVICE), extension: ".PNG" })).toBe(
      `_con.${"a".repeat(246)}.PNG`
    );
  });

  // Windows counts a name's length another way, and the lead stages there by hand.
  it.skipIf(process.platform === "win32")(
    "names a picture with a device name of the longest length so a folder takes its file",
    () => {
      const dir = mkdtempSync(path.join(tmpdir(), "inset-export-name-"));

      try {
        expect(() => {
          writeFileSync(
            path.join(dir, attachedFileName(picture(DEVICE))),
            "png"
          );
        }).not.toThrow();
      } finally {
        rmSync(dir, { force: true, recursive: true });
      }
    }
  );

  it("names a file's copy as the file was named", () => {
    expect(attachedFileName(attachedFile("Quote 1.pdf"))).toBe("Quote 1.pdf");
  });

  it.each([
    ["255 letters", picture("a".repeat(255)), `${"a".repeat(120)}.png`],
    [
      "accented letters past the limit",
      picture("é".repeat(200)),
      `${"é".repeat(120)}.png`,
    ],
    [
      "a family that would be cut in two",
      picture(`${"b".repeat(114)}👨‍👩‍👧`),
      `${"b".repeat(114)}.png`,
    ],
    [
      "a device name of the longest length",
      picture(DEVICE),
      `_con.${"a".repeat(115)}.png`,
    ],
    [
      "the PNG's own spelling of its extension",
      { ...picture("a".repeat(255)), extension: ".PNG" },
      `${"a".repeat(120)}.PNG`,
    ],
    [
      "a file's own long name",
      attachedFile(`${"a".repeat(240)}.pdf`),
      `${"a".repeat(120)}.pdf`,
    ],
    [
      "a file's name that a cut leaves as a device's",
      attachedFile(`con${" ".repeat(200)}x.pdf`),
      `_con${" ".repeat(116)}.pdf`,
    ],
    [
      "a file's name that is all extension",
      attachedFile(`a.${"x".repeat(200)}`),
      `a.${"x".repeat(122)}`,
    ],
  ])(
    "fits the staged copy of an attachment named with %s in the 259 characters Windows gives a whole path, cut at a whole character with its extension whole",
    (_, attachment, name) => {
      const room = nameRoomIn(WINDOWS_DRAGS, "win32");

      expect(attachedFileName(attachment, room)).toBe(name);
      expect(stagedIn(WINDOWS_DRAGS, name)).toBeLessThanOrEqual(259);
      expect(name).toSatisfy(isSafeFileName);
    }
  );

  it.each([
    [
      "among the spaces before its last word",
      `${"a".repeat(122)}   notes`,
      "a".repeat(122),
    ],
    [
      "at the dot before an extension too long to keep",
      `${"a".repeat(123)}.${"x".repeat(200)}`,
      "a".repeat(123),
    ],
    ["inside a name with no extension", "a".repeat(200), "a".repeat(124)],
    [
      "to a device's name and the spaces after it",
      `con${" ".repeat(200)}x`,
      "_con",
    ],
    ["to nothing but dots", `${".".repeat(130)}${"x".repeat(200)}`, "File"],
  ])(
    "ends the staged copy of a file whose name is cut %s in no space or dot, which Windows saves no file under",
    (_, file, name) => {
      const room = nameRoomIn(WINDOWS_DRAGS, "win32");

      expect(attachedFileName(attachedFile(file), room)).toBe(name);
      expect(name).toSatisfy(isSafeFileName);
    }
  );

  it("fills the 259 characters of a staged copy's path on Windows to the last one", () => {
    const name = attachedFileName(
      picture("a".repeat(255)),
      nameRoomIn(WINDOWS_DRAGS, "win32")
    );

    expect(stagedIn(WINDOWS_DRAGS, name)).toBe(259);
  });

  it("leaves a name whose staged path Windows takes as it is", () => {
    const room = nameRoomIn(WINDOWS_DRAGS, "win32");

    expect([
      attachedFileName(picture("Floor plan v2"), room),
      attachedFileName(attachedFile(`${"a".repeat(120)}.pdf`), room),
    ]).toStrictEqual(["Floor plan v2.png", `${"a".repeat(120)}.pdf`]);
  });

  it("keeps the 255 bytes a name gets on Windows too, where the staging folder is short", () => {
    const folder = String.raw`C:\T`;

    expect(
      attachedFileName(picture("é".repeat(200)), nameRoomIn(folder, "win32"))
    ).toBe(`${"é".repeat(125)}.png`);
  });

  it("fits a name on macOS in a folder's 255 bytes alone, however long the staging folder's path is", () => {
    const folder = `/private/var/folders/${"f".repeat(200)}/T/Inset Shelf`;

    expect(
      attachedFileName(picture("a".repeat(255)), nameRoomIn(folder, "darwin"))
    ).toBe(`${"a".repeat(251)}.png`);
  });

  it("still gives a name 16 characters where the Windows staging folder alone leaves it fewer", () => {
    const folder = `C:\\${"t".repeat(250)}`;

    expect(
      attachedFileName(picture("a".repeat(255)), nameRoomIn(folder, "win32"))
    ).toBe(`${"a".repeat(12)}.png`);
  });
});
