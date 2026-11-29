import { z } from "zod";

import { OriginSchema } from "./file-origin";
import {
  activeExists,
  AttachmentIdSchema,
  ColorSchema,
  ContextSchema,
  DrawingSceneSchema,
  DueSchema,
  HTML_MAX,
  ImageSchema,
  ItemIdSchema,
  itemsBelong,
  LinkSchema,
  PinsSchema,
  SectionIdSchema,
  SectionSchema,
  ShelfDocSchema,
  StepsSchema,
  StoredFileSchema,
  WindowRefSchema,
} from "./shelf";
import type { ShelfDoc } from "./shelf";
import { LINKS_MAX } from "./web-source";

/*
 * Every shelf format before the current one, as it was saved. Each reader
 * here owns its fields and their limits, so changing the current format
 * never changes how an older shelf reads.
 */

const TEXT_MAX_V4 = 20_000;
const TITLE_MAX_V4 = 300;
const NAME_MAX_V4 = 255;
const ATTACHMENTS_MAX_V4 = 12;

const Pixel = z.number().int().min(0).max(100_000);

/** The single pin of shelves before version 3, which became the first of `pins`. */
const LegacyPinSchema = z.object({ x: Pixel, y: Pixel });

const ItemBaseV1 = {
  createdAt: z.iso.datetime(),
  done: z.boolean(),
  id: ItemIdSchema,
  sectionId: SectionIdSchema,
};

const ItemBase = {
  ...ItemBaseV1,
  color: ColorSchema.nullable(),
  context: ContextSchema.nullable(),
};

/** What every item could hold besides its content in version 3. */
const MetaFieldsV3 = {
  description: z.string().max(20_000),
  due: DueSchema.nullable(),
  steps: StepsSchema,
  windows: z.array(WindowRefSchema).max(20),
};

const TextFields = {
  html: z.string().max(HTML_MAX).nullable().default(null),
  kind: z.literal("text"),
  links: z.array(LinkSchema).max(LINKS_MAX).default([]),
  text: z.string().min(1).max(TEXT_MAX_V4),
  via: z.enum(["typed", "selection"]),
};

/** An image as shelves before version 3 kept it: one pin at most. */
const ImageFieldsV2 = {
  image: ImageSchema,
  kind: z.literal("image"),
  note: z.string().max(TEXT_MAX_V4),
  pin: LegacyPinSchema.nullable(),
  source: z.string().max(200).nullable(),
  via: z.enum(["area", "pin", "paste", "drawing", "screenshot"]),
};

const PictureFields = {
  image: ImageSchema,
  pins: PinsSchema,
  scene: DrawingSceneSchema.optional(),
};

const PNG_EXTENSION = z.string().regex(/^\.png$/iu);

const ImageFields = {
  ...PictureFields,
  fileName: z.string().min(1).max(NAME_MAX_V4).optional(),
  extension: PNG_EXTENSION.optional(),
  kind: z.literal("image"),
  note: z.string().max(TEXT_MAX_V4),
  source: z.string().max(200).nullable(),
  title: z.string().max(TITLE_MAX_V4).nullable(),
  via: z.enum(["area", "pin", "paste", "drawing", "screenshot"]),
};

const FileFieldsV2 = {
  file: StoredFileSchema,
  kind: z.literal("file"),
  note: z.string().max(TEXT_MAX_V4),
};

const AttachmentBase = {
  addedAt: z.iso.datetime(),
  id: AttachmentIdSchema,
  origin: OriginSchema.optional().catch(undefined),
};

const AttachmentSchemaV4 = z.discriminatedUnion("kind", [
  z.object({
    ...AttachmentBase,
    ...PictureFields,
    kind: z.literal("image"),
    name: z.string().min(1).max(NAME_MAX_V4),
    extension: PNG_EXTENSION.optional(),
  }),
  z.object({
    ...AttachmentBase,
    file: StoredFileSchema,
    kind: z.literal("file"),
  }),
]);

const uniqueIds = (list: readonly { readonly id: string }[]): boolean =>
  new Set(list.map((entry) => entry.id)).size === list.length;

const MetaFieldsV4 = {
  ...MetaFieldsV3,
  attachments: z
    .array(AttachmentSchemaV4)
    .max(ATTACHMENTS_MAX_V4)
    .refine(uniqueIds, "Attachment ids must differ."),
};

/** The words a selection was captured with; a typed note has none. */
const capturedOf = (item: {
  readonly text: string;
  readonly via: "typed" | "selection";
}): string | null => (item.via === "selection" ? item.text : null);

/** The fourth format: attachments on every item, and an image or a file as an item of its own. */
const ShelfDocV4Schema = z
  .object({
    activeSectionId: SectionIdSchema,
    items: z.array(
      z.discriminatedUnion("kind", [
        z
          .object({
            ...ItemBase,
            ...MetaFieldsV4,
            ...TextFields,
            captured: z.string().max(TEXT_MAX_V4).nullable().optional(),
            capturedHtml: z.string().max(HTML_MAX).optional(),
          })
          // A shelf saved before `captured` reads a selection as captured as it stands.
          .transform((item) => ({
            ...item,
            captured:
              item.captured === undefined ? capturedOf(item) : item.captured,
          })),
        z.object({ ...ItemBase, ...MetaFieldsV4, ...ImageFields }),
        z.object({
          ...ItemBase,
          ...MetaFieldsV4,
          ...FileFieldsV2,
          origin: OriginSchema.optional().catch(undefined),
          title: z.string().max(TITLE_MAX_V4).nullable(),
        }),
      ])
    ),
    schemaVersion: z.literal(4),
    sections: z.array(SectionSchema).min(1),
  })
  .refine(activeExists, "The active section must exist.")
  .refine(itemsBelong, "Every item must belong to a section.");

type ShelfDocV4 = z.output<typeof ShelfDocV4Schema>;

/** The third format: everything but attachments. */
const ShelfDocV3Schema = z
  .object({
    activeSectionId: SectionIdSchema,
    items: z.array(
      z.discriminatedUnion("kind", [
        z.object({ ...ItemBase, ...MetaFieldsV3, ...TextFields }),
        z.object({ ...ItemBase, ...MetaFieldsV3, ...ImageFields }),
        z.object({
          ...ItemBase,
          ...MetaFieldsV3,
          ...FileFieldsV2,
          title: z.string().max(TITLE_MAX_V4).nullable(),
        }),
      ])
    ),
    schemaVersion: z.literal(3),
    sections: z.array(SectionSchema).min(1),
  })
  .refine(activeExists)
  .refine(itemsBelong);

type ShelfDocV3 = z.output<typeof ShelfDocV3Schema>;

type ItemV3 = ShelfDocV3["items"][number];

/** The second format: one pin per image, no titles or other metadata. */
const ShelfDocV2Schema = z
  .object({
    activeSectionId: SectionIdSchema,
    items: z.array(
      z.discriminatedUnion("kind", [
        z.object({ ...ItemBase, ...TextFields }),
        z.object({ ...ItemBase, ...ImageFieldsV2 }),
        z.object({ ...ItemBase, ...FileFieldsV2 }),
      ])
    ),
    schemaVersion: z.literal(2),
    sections: z.array(SectionSchema).min(1),
  })
  .refine(activeExists)
  .refine(itemsBelong);

type ItemV2 = z.output<typeof ShelfDocV2Schema>["items"][number];

/** The first shelf format: no source context, colours or files. */
const ShelfDocV1Schema = z
  .object({
    activeSectionId: SectionIdSchema,
    items: z.array(
      z.discriminatedUnion("kind", [
        z.object({ ...ItemBaseV1, ...TextFields }),
        z.object({
          ...ItemBaseV1,
          ...ImageFieldsV2,
          via: z.enum(["area", "pin", "paste"]),
        }),
      ])
    ),
    schemaVersion: z.literal(1),
    sections: z.array(SectionSchema).min(1),
  })
  .refine(activeExists)
  .refine(itemsBelong);

/** Text that holds valid JSON, parsed. */
const JsonTextSchema = z
  .string()
  .transform((text, ctx): z.core.util.JSONType => {
    try {
      return z.json().parse(JSON.parse(text));
    } catch {
      ctx.addIssue({ code: "custom", message: "not valid JSON" });

      return z.NEVER;
    }
  });

const NO_META_V3 = { description: "", due: null, steps: [], windows: [] };

/** A version 2 item with empty metadata; an image's one pin becomes pin 1. */
const upgradeItemV2 = (item: ItemV2): ItemV3 => {
  if (item.kind === "image") {
    const { pin, ...rest } = item;

    return {
      ...rest,
      ...NO_META_V3,
      pins: pin === null ? [] : [{ x: pin.x, y: pin.y }],
      title: null,
    };
  }

  if (item.kind === "file") {
    return { ...item, ...NO_META_V3, title: null };
  }

  return { ...item, ...NO_META_V3 };
};

const upgradeV2 = (doc: z.output<typeof ShelfDocV2Schema>): ShelfDocV3 => ({
  ...doc,
  items: doc.items.map(upgradeItemV2),
  schemaVersion: 3,
});

/** Every version 3 item as it was, with no attachments; a selection as captured as it stands. */
const upgradeV3 = (doc: ShelfDocV3): ShelfDocV4 => ({
  ...doc,
  items: doc.items.map((item) =>
    item.kind === "text"
      ? { ...item, attachments: [], captured: capturedOf(item) }
      : { ...item, attachments: [] }
  ),
  schemaVersion: 4,
});

/** A version 4 shelf in the current format, which is still version 4. */
const upgradeV4 = (doc: ShelfDocV4): ShelfDoc => doc;

const upgraded = (data: z.core.util.JSONType): ShelfDoc | null => {
  const fourth = ShelfDocV4Schema.safeParse(data);

  if (fourth.success) {
    return upgradeV4(fourth.data);
  }

  const third = ShelfDocV3Schema.safeParse(data);

  if (third.success) {
    return upgradeV4(upgradeV3(third.data));
  }

  const second = ShelfDocV2Schema.safeParse(data);

  if (second.success) {
    return upgradeV4(upgradeV3(upgradeV2(second.data)));
  }

  const first = ShelfDocV1Schema.safeParse(data);

  return first.success
    ? upgradeV4(
        upgradeV3(
          upgradeV2({
            ...first.data,
            items: first.data.items.map((item) => ({
              ...item,
              color: null,
              context: null,
            })),
            schemaVersion: 2,
          })
        )
      )
    : null;
};

/** Reads a stored shelf in any known format, upgrading older ones; null when it is neither. */
export const parseShelfDocument = (raw: string): ShelfDoc | null => {
  const json = JsonTextSchema.safeParse(raw);

  if (!json.success) {
    return null;
  }

  const current = ShelfDocSchema.safeParse(json.data);

  return current.success ? current.data : upgraded(json.data);
};
