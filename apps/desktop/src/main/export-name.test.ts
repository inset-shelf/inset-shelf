import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { isSafeFileName } from "@shared/local-path";
import { AttachmentIdSchema } from "@shared/shelf";
import type { AttachedImage } from "@shared/shelf";
import { describe, expect, it } from "vite-plus/test";

import { attachedFileName } from "./export-name";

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
    expect(
      attachedFileName({
        addedAt: "2026-12-01T10:00:00.000Z",
        file: {
          bytes: 3,
          name: "Quote 1.pdf",
          stored: "00000000-0000-4000-8000-000000000003.pdf",
        },
        id: ID,
        kind: "file",
      })
    ).toBe("Quote 1.pdf");
  });
});
