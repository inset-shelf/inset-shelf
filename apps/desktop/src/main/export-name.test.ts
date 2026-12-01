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
