import { CODE_EDITORS } from "./code-editors";
import type { CodeEditor } from "./code-editors";
import { shownFolder } from "./file-origin";
import { fileSizeText, whenText } from "./format";
import type {
  AttachedFile,
  AttachedImage,
  Attachment,
  AttachmentId,
  ShelfItem,
  Via,
} from "./shelf";
import { sourceApp } from "./web-source";

/**
 * What every part of the shelf asks of an entry: its words, its name, its
 * attachments and how it came.
 */

/** What an entry is called by how it came: a picture's kind, and the name of an entry with no words and nothing attached. */
export const ENTRY_KIND: Readonly<Record<Via, string>> = {
  area: "Screen area",
  drawing: "Drawing",
  file: "File",
  paste: "Pasted image",
  pin: "Pinned spot",
  screenshot: "Screenshot",
  selection: "Selection",
  typed: "Note",
};

/** What an attachment is called in tooltips, drags and plain-text copies. */
export const attachmentName = (attachment: Attachment): string =>
  attachment.kind === "file" ? attachment.file.name : attachment.name;

/** Whether an entry says anything in words; words that are only spaces say nothing. */
export const hasWords = (item: ShelfItem): boolean => item.text.trim() !== "";

/** What an entry is called: its words, else its first attachment's name, else what kind of entry it is. */
export const entryName = (item: ShelfItem): string => {
  if (hasWords(item)) {
    return item.text;
  }

  const [first] = item.attachments;

  return first === undefined ? ENTRY_KIND[item.via] : attachmentName(first);
};

/** The first picture an entry holds. */
export const firstPicture = (item: ShelfItem): AttachedImage | null =>
  item.attachments.find(
    (attachment): attachment is AttachedImage => attachment.kind === "image"
  ) ?? null;

/** The first file an entry holds. */
export const firstFile = (item: ShelfItem): AttachedFile | null =>
  item.attachments.find(
    (attachment): attachment is AttachedFile => attachment.kind === "file"
  ) ?? null;

/** What a closed row shows at its end and an open row large: the first picture, else the first attachment. */
export const leadAttachment = (item: ShelfItem): Attachment | null =>
  firstPicture(item) ?? item.attachments[0] ?? null;

/** The attachment of an entry with this id. */
export const attachmentIn = (
  item: ShelfItem,
  attachmentId: AttachmentId
): Attachment | null =>
  item.attachments.find((attachment) => attachment.id === attachmentId) ?? null;

/** Whether an entry came to the shelf as a picture: captured, pasted, drawn or added from a file, its picture still first. */
export const cameAsPicture = (item: ShelfItem): boolean =>
  item.via !== "typed" &&
  item.via !== "selection" &&
  item.attachments[0]?.kind === "image";

/** What ⌘O does on an entry: annotate a picture, or open where the entry came from; null when it does nothing. */
export type OpenTarget =
  | { readonly kind: "annotate"; readonly attachmentId: AttachmentId }
  /** `app` is null for a page, which opens in the browser. */
  | { readonly kind: "source"; readonly app: string | null }
  | null;

/**
 * ⌘O annotates an entry that came as a picture, else opens where it came
 * from when the shelf knows, else annotates its first picture.
 */
export const openTarget = (
  item: ShelfItem,
  mac = true,
  editors: readonly CodeEditor[] = CODE_EDITORS
): OpenTarget => {
  const [first] = item.attachments;

  if (cameAsPicture(item) && first !== undefined) {
    return { attachmentId: first.id, kind: "annotate" };
  }

  const app = sourceApp(item.context, mac, editors);

  if (app !== null || (item.context?.url ?? null) !== null) {
    return { app, kind: "source" };
  }

  const picture = firstPicture(item);

  return picture === null
    ? null
    : { attachmentId: picture.id, kind: "annotate" };
};

/** A part of a row's second line; `searched` when a search looks at its words (shelf.ts searchableText), so it marks them there. */
export interface KindPart {
  readonly text: string;
  readonly searched: boolean;
  /** A folder loses its start when it doesn't fit, so its nearest folders show; other words lose their end. */
  readonly cut?: "start";
}

const said = (text: string): KindPart => ({ searched: false, text });
const found = (text: string): KindPart => ({ searched: true, text });

type SecondLine = (
  item: ShelfItem,
  now: Date,
  home: string | null
) => readonly KindPart[];

/** A note's line: a linked window's app, else that it has one, else what kind of note. */
const noteLine = (item: ShelfItem): readonly KindPart[] => {
  const [window] = item.windows;
  const name = window?.app ?? window?.title ?? null;

  if (name !== null) {
    return [found(name)];
  }

  if (window !== undefined) {
    return [said("Linked window")];
  }

  return [said(ENTRY_KIND[item.via === "selection" ? "selection" : "typed"])];
};

/** A file's line: its name when words take the first line, the folder it came from, then its size, or "Picture". */
const fileLine: SecondLine = (item, _now, home) => {
  const [first] = item.attachments;

  if (first === undefined) {
    return noteLine(item);
  }

  const named = hasWords(item) ? [found(attachmentName(first))] : [];

  const folder: readonly KindPart[] =
    first.origin === undefined
      ? []
      : [{ ...found(shownFolder(first.origin, home)), cut: "start" }];

  return [
    ...named,
    ...folder,
    said(first.kind === "file" ? fileSizeText(first.file.bytes) : "Picture"),
  ];
};

/**
 * A picture's line: with words, what kind of picture it is and the display
 * it was taken on. Without, its first line already says its kind, so the
 * display, else when it was added.
 */
const pictureLine =
  (via: Via): SecondLine =>
  (item, now) => {
    const picture = firstPicture(item);

    if (picture === null) {
      return noteLine(item);
    }

    const display =
      picture.display === undefined ? null : found(picture.display);

    if (!hasWords(item)) {
      return [display ?? said(whenText(item.createdAt, now))];
    }

    const kind = said(ENTRY_KIND[via]);

    return display === null ? [kind] : [kind, display];
  };

/** What a row's second line says when the entry has no source, by how it came, in parts shown with " · " between. `home` writes a folder from "~". */
export const SECOND_LINE: Readonly<Record<Via, SecondLine>> = {
  area: pictureLine("area"),
  drawing: pictureLine("drawing"),
  file: fileLine,
  paste: pictureLine("paste"),
  pin: pictureLine("pin"),
  screenshot: pictureLine("screenshot"),
  selection: noteLine,
  typed: noteLine,
};
