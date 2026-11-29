import type { z } from "zod";

import { FileItemSchema, ImageItemSchema, TextItemSchema } from "../shelf";
import type { FileItem, ImageItem, TextItem } from "../shelf";

/**
 * Entries for tests: a note, a picture and a file, each from the fields it
 * kept in version 4, over defaults with no metadata. Tests build entries
 * only here, so a change to how entries are stored changes these alone.
 */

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

export const textEntry = (
  fields: Partial<z.input<typeof TextItemSchema>> = {}
): TextItem =>
  TextItemSchema.parse({
    ...BASE,
    kind: "text",
    text: "Call Marco",
    via: "typed",
    ...fields,
  });

export const pictureEntry = (
  fields: Partial<z.input<typeof ImageItemSchema>> = {}
): ImageItem =>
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

export const fileEntry = (
  fields: Partial<z.input<typeof FileItemSchema>> = {}
): FileItem =>
  FileItemSchema.parse({
    ...BASE,
    file: { bytes: 10, name: "plan.pdf", stored: `${uuid(60)}.pdf` },
    kind: "file",
    note: "",
    title: null,
    ...fields,
  });
