import type { ShelfHere } from "@shared/contracts";
import { FROM_HERE, parseSearch } from "@shared/due";
import type { WhatsNewView } from "@shared/tutorial";
import { useLayoutEffect, useState } from "react";
import type { RefObject } from "react";

const LONG_PLACEHOLDER = "Search or due:today";
const SHORT_PLACEHOLDER = "Search";

const MOST_COMPACT = {
  badge: "dot",
  chip: "count",
  field: "bare",
  placeholder: SHORT_PLACEHOLDER,
} as const;

/**
 * The header's looks, roomiest first. Each gives the search field more room
 * than the one before: the placeholder shortens, then the from-here chip's
 * words ("2 from here", "Here · 2", "2"), then the What's new badge keeps
 * only its dot, then the field drops its search mark and its buttons close
 * up, which a search beside the pressed chip and Clear Search needs at the
 * narrowest shelf. The header (shelf-app.tsx) carries the look as
 * `data-chip-look`, `data-badge-look` and `data-field-look`, which the chip,
 * the badge and the field read.
 */
const LOOKS = [
  {
    badge: "words",
    chip: "words",
    field: "mark",
    placeholder: LONG_PLACEHOLDER,
  },
  {
    badge: "words",
    chip: "words",
    field: "mark",
    placeholder: SHORT_PLACEHOLDER,
  },
  {
    badge: "words",
    chip: "here",
    field: "mark",
    placeholder: SHORT_PLACEHOLDER,
  },
  { badge: "dot", chip: "here", field: "mark", placeholder: SHORT_PLACEHOLDER },
  {
    badge: "dot",
    chip: "count",
    field: "mark",
    placeholder: SHORT_PLACEHOLDER,
  },
  MOST_COMPACT,
] as const;

const [ROOMIEST] = LOOKS;

export type HeaderLook = (typeof LOOKS)[number];

/** The words the field must show whole: its placeholder while empty, from:here while it filters by it, and room for "Search" while other words are typed. */
const wordsToShow = (look: HeaderLook, query: string): string => {
  if (query === "") {
    return look.placeholder;
  }

  return parseSearch(query).here ? FROM_HERE : SHORT_PLACEHOLDER;
};

let pen: CanvasRenderingContext2D | null = null;

/** Whether the field shows these words whole: their width in its type against its content box. */
const fits = (input: HTMLInputElement, words: string): boolean => {
  const style = getComputedStyle(input);

  pen ??= document.createElement("canvas").getContext("2d");

  if (pen === null) {
    return true;
  }

  pen.font = style.font;
  pen.letterSpacing = style.letterSpacing;

  const room =
    input.getBoundingClientRect().width -
    Number(style.borderLeftWidth.replace("px", "")) -
    Number(style.borderRightWidth.replace("px", "")) -
    Number(style.paddingLeft.replace("px", "")) -
    Number(style.paddingRight.replace("px", ""));

  return Math.ceil(pen.measureText(words).width) <= room;
};

const show = (header: HTMLElement, look: HeaderLook): void => {
  header.dataset.badgeLook = look.badge;
  header.dataset.chipLook = look.chip;
  header.dataset.fieldLook = look.field;
};

/**
 * The roomiest look whose search field still shows its words whole, read
 * from the field itself rather than the window's width: a two-digit count,
 * the badge or Clear Search take room a fixed width wouldn't know of. Each
 * look is drawn and measured in turn before the frame is painted, whenever
 * the header's width, the search or what shares the header changes. Where
 * none fits, the most compact one stays.
 */
export const useHeaderLook = (
  header: RefObject<HTMLElement | null>,
  input: RefObject<HTMLInputElement | null>,
  {
    here,
    query,
    whatsNew,
  }: {
    readonly query: string;
    /** What shares the header with the field, taking room in it: the from-here chip's items and the What's new badge. */
    readonly here: ShelfHere | null | undefined;
    readonly whatsNew: WhatsNewView | null;
  }
): HeaderLook => {
  const [look, setLook] = useState<HeaderLook>(ROOMIEST);
  const count = here?.ids.length ?? 0;
  const badge = whatsNew !== null;

  useLayoutEffect(() => {
    const bar = header.current;
    const field = input.current;

    const fit = (): void => {
      if (bar === null || field === null) {
        return;
      }

      const chosen =
        LOOKS.find((each) => {
          show(bar, each);

          return fits(field, wordsToShow(each, query));
        }) ?? MOST_COMPACT;

      show(bar, chosen);
      setLook(chosen);
    };

    // oxlint-disable-next-line react/set-state-in-effect -- a layout measurement, not derived state.
    fit();

    const observer = new ResizeObserver(fit);

    if (bar !== null) {
      observer.observe(bar);
    }

    return () => {
      observer.disconnect();
    };
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- the chip's count and the badge take room in the header, so they ask for a new measurement.
  }, [badge, count, header, input, query]);

  return look;
};
