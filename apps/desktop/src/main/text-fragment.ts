import { PAGE_URL_MAX } from "@shared/shelf";
import type { ShelfItem } from "@shared/shelf";
import { isPageAddress } from "@shared/web-source";

const EXACT_TEXT_MAX = 80;
const RANGE_END_LIMIT = EXACT_TEXT_MAX / 2;

const wordsByLine = (words: string): readonly (readonly string[])[] =>
  words
    .split(/\r\n?|\n/u)
    .map((line) => line.split(/\s+/u).filter((word) => word !== ""))
    .filter((line) => line.length > 0);

const firstWords = (words: readonly string[]): readonly string[] | null => {
  const [first] = words;

  if (first === undefined || first.length > EXACT_TEXT_MAX) {
    return null;
  }

  const taken = [first];
  let { length } = first;

  for (const word of words.slice(1)) {
    length += 1 + word.length;

    if (length > RANGE_END_LIMIT) {
      break;
    }

    taken.push(word);
  }

  return taken;
};

const lastWords = (words: readonly string[]): readonly string[] | null =>
  firstWords(words.toReversed())?.toReversed() ?? null;

/** A text directive's term: percent-encoded, with "-", "," and "&" too, which the directive itself uses. */
const term = (words: readonly string[]): string =>
  encodeURIComponent(words.join(" ")).replaceAll("-", "%2D");

const termsFor = (words: string): readonly string[] | null => {
  const lines = wordsByLine(words);
  const [first] = lines;
  const last = lines.at(-1);

  if (first === undefined || last === undefined) {
    return null;
  }

  // One term never matches across a paragraph's end, so words over lines are found by their ends.
  if (lines.length === 1 && first.join(" ").length <= EXACT_TEXT_MAX) {
    return [term(first)];
  }

  const start = firstWords(first);

  if (start === null) {
    return null;
  }

  const end = lastWords(lines.length === 1 ? first.slice(start.length) : last);

  return end === null ? null : [term(start), term(end)];
};

/** Keep the original anchor as a fallback when the browser can't match the selection. */
const pageAtWords = (page: string, words: string): string => {
  // A selection clipped mid-emoji can end in an unpaired surrogate, which encodeURIComponent rejects.
  if (/\p{Surrogate}/u.test(words)) {
    return page;
  }

  const terms = termsFor(words);

  if (terms === null) {
    return page;
  }

  const parsed = new URL(page);
  const anchor = parsed.hash.split(":~:")[0] ?? "";

  parsed.hash = `${anchor}:~:text=${terms.join(",")}`;

  return parsed.href.length > PAGE_URL_MAX ? page : parsed.href;
};

/** Only open a page the item holds. Only its own source can receive the original selection. */
export const pageToOpen = (
  item:
    | Pick<ShelfItem, "context" | "links" | "text" | "via" | "captured">
    | undefined,
  link?: string
): string | null => {
  if (item === undefined) {
    return null;
  }

  const source = item.context?.url;
  const target = link ?? source;

  if (target === undefined || target === null || !isPageAddress(target)) {
    return null;
  }

  if (link !== undefined) {
    const known =
      source === link ||
      item.links.some(({ url }) => url === link) ||
      item.text.includes(link);

    return known ? link : null;
  }

  return item.via === "selection" && item.captured !== null
    ? pageAtWords(target, item.captured)
    : target;
};
