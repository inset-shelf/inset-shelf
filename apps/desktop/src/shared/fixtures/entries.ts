import type { z } from "zod";

import { AttachedImageSchema, ItemSchema } from "../shelf";
import type {
  AttachedImage,
  Attachment,
  ItemContext,
  MainOp,
  ShelfItem,
} from "../shelf";
import {
  FileItemV4Schema,
  ImageItemV4Schema,
  TextItemV4Schema,
  upgradeItemV4,
} from "../shelf-formats";

/**
 * Entries for tests over defaults with no metadata. A note, a picture and a
 * file each take the fields they kept in version 4 and read as the shelf
 * reads that version now; `entry` takes the fields it keeps now. Tests build
 * entries only here, so a change to how entries are stored changes these
 * alone.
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

export const entry = (
  fields: Partial<z.input<typeof ItemSchema>> = {}
): ShelfItem =>
  ItemSchema.parse({
    ...BASE,
    captured: null,
    html: null,
    links: [],
    text: "Call Marco",
    via: "typed",
    ...fields,
  });

export const textEntry = (
  fields: Partial<z.input<typeof TextItemV4Schema>> = {}
): ShelfItem =>
  upgradeItemV4(
    TextItemV4Schema.parse({
      ...BASE,
      kind: "text",
      text: "Call Marco",
      via: "typed",
      ...fields,
    })
  );

export const pictureEntry = (
  fields: Partial<z.input<typeof ImageItemV4Schema>> = {}
): ShelfItem =>
  upgradeItemV4(
    ImageItemV4Schema.parse({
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
    })
  );

export const fileEntry = (
  fields: Partial<z.input<typeof FileItemV4Schema>> = {}
): ShelfItem =>
  upgradeItemV4(
    FileItemV4Schema.parse({
      ...BASE,
      file: { bytes: 10, name: "plan.pdf", stored: `${uuid(60)}.pdf` },
      kind: "file",
      note: "",
      title: null,
      ...fields,
    })
  );

/** A picture an entry holds, over defaults: a screenshot's, with no pins. */
export const pictureAttachment = (
  fields: Partial<z.input<typeof AttachedImageSchema>> = {}
): AttachedImage =>
  AttachedImageSchema.parse({
    addedAt: "2026-11-05T10:00:00.000Z",
    id: uuid(70),
    image: {
      file: `${uuid(50)}.png`,
      heightPx: 600,
      pixelsPerDip: 2,
      widthPx: 960,
    },
    kind: "image",
    name: "Screenshot",
    pins: [],
    ...fields,
  });

/** The operation that adds an entry holding these pictures or files and no words, as a capture, a paste, a drawing or an added file does. */
export const addAttached = (
  attachments: readonly Attachment[],
  via: Extract<MainOp, { readonly type: "addAttached" }>["via"] = "screenshot",
  context: ItemContext | null = null
): MainOp => ({ attachments, context, type: "addAttached", via });
