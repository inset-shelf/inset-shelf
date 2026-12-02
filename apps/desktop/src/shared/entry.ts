import { CODE_EDITORS } from "./code-editors";
import type { CodeEditor } from "./code-editors";
import type {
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

/** What a closed row shows at its end and an open row large: the first picture, else the first attachment. */
export const leadAttachment = (item: ShelfItem): Attachment | null =>
  firstPicture(item) ?? item.attachments[0] ?? null;

/** The attachment of an entry with this id; null too when there is no entry. */
export const attachmentIn = (
  item: ShelfItem | undefined,
  attachmentId: AttachmentId
): Attachment | null =>
  item?.attachments.find((attachment) => attachment.id === attachmentId) ??
  null;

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
 * from when the shelf knows, else annotates its first picture. A ChatGPT
 * thread kept by its title alone counts as known only while `chatLookups`
 * is on (web-source.ts sourceApp).
 */
export const openTarget = (
  item: ShelfItem,
  mac = true,
  chatLookups = false,
  editors: readonly CodeEditor[] = CODE_EDITORS
): OpenTarget => {
  const [first] = item.attachments;

  if (cameAsPicture(item) && first !== undefined) {
    return { attachmentId: first.id, kind: "annotate" };
  }

  const app = sourceApp(item.context, mac, chatLookups, editors);

  if (app !== null || (item.context?.url ?? null) !== null) {
    return { app, kind: "source" };
  }

  const picture = firstPicture(item);

  return picture === null
    ? null
    : { attachmentId: picture.id, kind: "annotate" };
};
