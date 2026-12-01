import { z } from "zod";

import { ENTRY_KIND } from "./entry";
import { OriginSchema } from "./file-origin";
import {
  activeExists,
  AttachmentIdSchema,
  ColorSchema,
  ContextSchema,
  DrawingSceneSchema,
  DueSchema,
  HexColorSchema,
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
import type {
  AttachedImage,
  Attachment,
  AttachmentId,
  ItemId,
  ShelfDoc,
  ShelfItem,
} from "./shelf";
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
  customColor: HexColorSchema.optional(),
  context: ContextSchema.nullable(),
};

/** What an archived item kept in versions 3 and 4; an active item has none of it. */
const ArchiveFieldsV4 = {
  archivedAt: z.iso.datetime().optional(),
  archivedFrom: z.string().max(60).optional(),
  archivedSectionGone: z.literal(true).optional(),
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

/** A note in the fourth format: its words, and a selection's as captured. */
export const TextItemV4Schema = z
  .object({
    ...ItemBase,
    ...MetaFieldsV4,
    ...ArchiveFieldsV4,
    ...TextFields,
    captured: z.string().max(TEXT_MAX_V4).nullable().optional(),
    capturedHtml: z.string().max(HTML_MAX).optional(),
  })
  // A shelf saved before `captured` reads a selection as captured as it stands.
  .transform((item) => ({
    ...item,
    captured: item.captured === undefined ? capturedOf(item) : item.captured,
  }));

/** An image in the fourth format: a picture of its own, with a title and a caption. */
export const ImageItemV4Schema = z.object({
  ...ItemBase,
  ...MetaFieldsV4,
  ...ArchiveFieldsV4,
  ...ImageFields,
});

/** A file in the fourth format: a file of its own, with a title and a caption. */
export const FileItemV4Schema = z.object({
  ...ItemBase,
  ...MetaFieldsV4,
  ...ArchiveFieldsV4,
  ...FileFieldsV2,
  origin: OriginSchema.optional().catch(undefined),
  title: z.string().max(TITLE_MAX_V4).nullable(),
});

const ItemV4Schema = z.discriminatedUnion("kind", [
  TextItemV4Schema,
  ImageItemV4Schema,
  FileItemV4Schema,
]);

type ItemV4 = z.output<typeof ItemV4Schema>;

type ImageItemV4 = z.output<typeof ImageItemV4Schema>;

type FileItemV4 = z.output<typeof FileItemV4Schema>;

/** The fourth format: attachments on every item, and an image or a file as an item of its own. */
const ShelfDocV4Schema = z
  .object({
    activeSectionId: SectionIdSchema,
    items: z.array(ItemV4Schema),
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
        z.object({
          ...ItemBase,
          ...MetaFieldsV3,
          ...ArchiveFieldsV4,
          ...TextFields,
        }),
        z.object({
          ...ItemBase,
          ...MetaFieldsV3,
          ...ArchiveFieldsV4,
          ...ImageFields,
        }),
        z.object({
          ...ItemBase,
          ...MetaFieldsV3,
          ...ArchiveFieldsV4,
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

const HEX_DIGITS = "0123456789abcdef".split("");

/**
 * The attachment id an older image's picture or file's file takes: the
 * entry's own id, unless one of its attachments already has it, else the
 * first free id of those that differ from it only in their last digit. 15
 * candidates for at most 12 attachments, so one is always free.
 */
export const ownAttachmentId = (item: {
  readonly id: ItemId;
  readonly attachments: readonly { readonly id: string }[];
}): AttachmentId => {
  const taken = new Set(item.attachments.map((attachment) => attachment.id));
  const stem = item.id.slice(0, -1);
  const last = item.id.slice(-1);

  const others = HEX_DIGITS.flatMap((digit) =>
    digit === last ? [] : [`${stem}${digit}`]
  );

  return AttachmentIdSchema.parse(
    [item.id, ...others].find((id) => !taken.has(id)) ?? item.id
  );
};

/**
 * An older image's or file's words: its title over its caption, each only
 * when it says something. A title that only repeats its own picture's or
 * file's name counts as none, and a caption that repeats the title shows
 * once.
 */
export const entryWords = (
  title: string | null,
  note: string,
  ownName: string
): string => {
  const named =
    title === null || title.trim() === "" || title === ownName ? null : title;

  const noted = note.trim() === "" ? null : note;

  if (named === null) {
    return noted ?? "";
  }

  return noted === null || noted === named ? named : `${named}\n${noted}`;
};

const ownName = (item: ImageItemV4 | FileItemV4): string =>
  item.kind === "file"
    ? item.file.name
    : (item.fileName ?? ENTRY_KIND[item.via]);

/** An older image's picture, or a file entry's file, as its first attachment, added when the entry was. */
const ownAttachment = (item: ImageItemV4 | FileItemV4): Attachment => {
  const base = { addedAt: item.createdAt, id: ownAttachmentId(item) };

  if (item.kind === "file") {
    return item.origin === undefined
      ? { ...base, file: item.file, kind: "file" }
      : { ...base, file: item.file, kind: "file", origin: item.origin };
  }

  const picture: AttachedImage = {
    ...base,
    image: item.image,
    kind: "image",
    name: ownName(item),
    pins: item.pins,
  };

  const drawn =
    item.scene === undefined ? picture : { ...picture, scene: item.scene };

  const spelled =
    item.extension === undefined
      ? drawn
      : { ...drawn, extension: item.extension };

  return item.source === null ? spelled : { ...spelled, display: item.source };
};

/** An older image's or file's archive keys and custom colour on its entry, each only when it had it. */
const withKept = (
  item: ImageItemV4 | FileItemV4,
  entry: ShelfItem
): ShelfItem => {
  const kept = { ...entry };

  if (item.archivedAt !== undefined) {
    kept.archivedAt = item.archivedAt;
  }

  if (item.archivedFrom !== undefined) {
    kept.archivedFrom = item.archivedFrom;
  }

  if (item.archivedSectionGone !== undefined) {
    kept.archivedSectionGone = item.archivedSectionGone;
  }

  if (item.customColor !== undefined) {
    kept.customColor = item.customColor;
  }

  return kept;
};

/**
 * A version 4 entry as words plus attachments. A note stays as it was. An
 * image's picture or a file's file becomes its first attachment, its title
 * and caption its words, and a picture added from a file came as a file.
 */
export const upgradeItemV4 = (item: ItemV4): ShelfItem => {
  if (item.kind === "text") {
    const { kind: _note, ...note } = item;

    return note;
  }

  const { color, context, createdAt, description, done, due, id } = item;
  const { sectionId, steps, windows } = item;
  const text = entryWords(item.title, item.note, ownName(item));

  return withKept(item, {
    attachments: [ownAttachment(item), ...item.attachments],
    captured: text === "" ? null : text,
    color,
    context,
    createdAt,
    description,
    done,
    due,
    html: null,
    id,
    links: [],
    sectionId,
    steps,
    text,
    via:
      item.kind === "file" || item.fileName !== undefined ? "file" : item.via,
    windows,
  });
};

/** A version 4 shelf as version 5; null when it would be one this build can't save. */
const upgradeV4 = (doc: ShelfDocV4): ShelfDoc | null => {
  const fifth = ShelfDocSchema.safeParse({
    ...doc,
    items: doc.items.map(upgradeItemV4),
    schemaVersion: 5,
  });

  return fifth.success ? fifth.data : null;
};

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
