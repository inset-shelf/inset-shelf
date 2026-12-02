import {
  ChatGptIcon,
  ClaudeIcon,
  FigmaIcon,
  GithubIcon,
  Link01Icon,
  NewTwitterIcon,
  Notion01Icon,
  SlackIcon,
  SourceCodeIcon,
  YoutubeIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "@inset/ui/lib/utils";
import { codeAction, codeWay } from "@shared/code-editors";
import { tagHex } from "@shared/colors";
import { insetUrl } from "@shared/inset-url";
import { sourceLines } from "@shared/shelf";
import type {
  ImageItem,
  ItemContext,
  ShelfItem,
  Step,
  TextItem,
  WindowRef,
} from "@shared/shelf";
import { openingApp, sourceLabel } from "@shared/web-source";
import type { Service } from "@shared/web-source";
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

import { PinMarker } from "@/shared/pin-marker";
import { isMac } from "@/shared/platform";
import { coach } from "@/tutorial/anchors";

import { whenText } from "./format";
import {
  filledSteps,
  PinLegend,
  StepChecklist,
  WindowStrip,
} from "./item-meta";

/**
 * An item's card as the shelf draws it (item-row.tsx) and the Archive shows
 * it, read-only: a pane on the window's material, outlined. This module holds
 * the parts that only show an item, so both draw them alike.
 */
export const CARD =
  "group bg-background/60 relative flex items-start gap-3 rounded-lg border px-3 py-2.5";

/** The frame around a picture, with a hairline inside its edge. */
export const PICTURE_FRAME =
  "bg-muted after:ring-foreground/10 relative block shrink-0 overflow-hidden rounded-md after:pointer-events-none after:absolute after:inset-0 after:rounded-md after:ring-1 after:ring-inset";

const SERVICE_ICON: Record<Service, typeof Link01Icon> = {
  chatgpt: ChatGptIcon,
  claude: ClaudeIcon,
  figma: FigmaIcon,
  github: GithubIcon,
  linear: Link01Icon,
  notion: Notion01Icon,
  slack: SlackIcon,
  t3code: SourceCodeIcon,
  x: NewTwitterIcon,
  youtube: YoutubeIcon,
};

/**
 * "site · page": the page's part leaves the line whole, its " · " with it,
 * when too little of it would fit to read, so no line ends on a bare "· …".
 */
const SourceText = ({ label }: { readonly label: string }) => {
  const at = label.indexOf(" · ");

  if (at === -1) {
    return <span className="truncate">{label}</span>;
  }

  return (
    <span className="flex h-4 min-w-0 flex-wrap overflow-hidden">
      <span className="truncate">{label.slice(0, at)}</span>
      <span className="min-w-[7ch] flex-[1_1_0] truncate ps-1">
        · {label.slice(at + 3)}
      </span>
    </span>
  );
};

/** What a click on a source that opens in `app` does, in its tooltip's words: a code file opens in its editor or is shown in its folder, as the shelf says it. */
const clickOf = (context: ItemContext, app: string): string => {
  const way = context.code === null ? null : codeWay(app, context.code);

  return way === null ? `Open ${app}` : codeAction(app, way, isMac);
};

/**
 * Where an item came from, in one quiet line: the site and what on it for
 * pages the shelf knows, else the app and window. A page address opens in the
 * browser.
 */
export const SourceLine = ({
  context,
  onOpenLink,
}: {
  readonly context: ItemContext;
  readonly onOpenLink: () => void;
}): ReactNode => {
  const { label, service } = sourceLabel(context);
  const icon = service === null ? Link01Icon : SERVICE_ICON[service];
  // A desktop app it came from opens again (elsewhere than macOS, only at a link); else the page does.
  const app = openingApp(context, isMac);

  // The line is cut short to fit; a hover shows the whole title, app and address.
  const whole = sourceLines(context).join("\n");

  if (context.url === null && app === null) {
    return label === "" ? null : (
      <p
        className="text-muted-foreground flex min-w-0 items-center gap-1 text-xs"
        title={whole}
      >
        {service === null ? null : (
          <HugeiconsIcon className="shrink-0" icon={icon} size={12} />
        )}
        <SourceText label={label} />
      </p>
    );
  }

  return (
    <button
      className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 flex min-w-0 items-center gap-1 self-start rounded-sm text-left text-xs outline-none focus-visible:ring-3"
      {...coach("item-source")}
      onClick={onOpenLink}
      title={app === null ? whole : `${whole}\n\n${clickOf(context, app)}`}
      type="button"
    >
      <HugeiconsIcon className="shrink-0" icon={icon} size={12} />
      <SourceText label={label === "" ? (context.url ?? "") : label} />
    </button>
  );
};

const hostOf = (url: string): string =>
  new URL(url).hostname.replace(/^www\./u, "");

/** The links in a copied selection, listed while the item is open; each opens in the browser. */
export const LinkList = ({
  links,
  onOpenLink,
}: {
  readonly links: TextItem["links"];
  readonly onOpenLink: (url: string) => void;
}) => (
  <div className="flex flex-col gap-0.5">
    {links.map((link) => (
      <button
        className="hover:bg-foreground/5 focus-visible:ring-ring/50 -mx-1 flex min-w-0 items-center gap-1.5 rounded-sm px-1 py-0.5 text-left text-xs outline-none focus-visible:ring-3"
        key={link.url}
        onClick={() => {
          onOpenLink(link.url);
        }}
        title={link.url}
        type="button"
      >
        <HugeiconsIcon
          className="text-muted-foreground shrink-0"
          icon={Link01Icon}
          size={12}
        />
        <span className="truncate">{link.text}</span>
        {link.text === link.url ? null : (
          <span className="text-muted-foreground shrink-0">
            {hostOf(link.url)}
          </span>
        )}
      </button>
    ))}
  </div>
);

/** Badges wrapped below the line are out of sight, so screen readers skip them too. */
const hideWrapped = (line: HTMLElement): void => {
  const { bottom } = line.getBoundingClientRect();

  for (const badge of line.children) {
    if (badge.getBoundingClientRect().top >= bottom) {
      badge.setAttribute("aria-hidden", "true");
    } else {
      badge.removeAttribute("aria-hidden");
    }
  }
};

/**
 * A line with its words on the left and the metadata badges right-aligned.
 * The words keep at least 14 characters; badges that don't fit wrap out of
 * sight, lowest priority first, so the line never grows. `reach` lets the
 * badges run on under the More button's column, below its button.
 */
export const BadgeLine = ({
  badges,
  children,
  reach,
}: {
  readonly badges: readonly ReactNode[];
  readonly children: ReactNode;
  readonly reach: boolean;
}) => {
  const words = children !== null && children !== undefined;
  const ref = useRef<HTMLDivElement>(null);

  // A new observer reports once on every render, when the badges may have changed, and again on each resize.
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry?.target instanceof HTMLElement) {
        hideWrapped(entry.target);
      }
    });

    if (ref.current !== null) {
      observer.observe(ref.current);
    }

    return () => {
      observer.disconnect();
    };
  });

  if (badges.length === 0) {
    return words ? <div className="flex min-w-0">{children}</div> : null;
  }

  return (
    <div className={cn("flex min-w-0 items-center gap-2", reach && "-mr-9")}>
      {words ? <div className="flex min-w-0 flex-1">{children}</div> : null}
      <div
        className={cn(
          // Never narrower than its widest badge, the Due chip: the words give way first.
          "ml-auto flex h-5 min-w-min shrink-0 flex-wrap justify-end gap-1 overflow-hidden",
          words ? "max-w-[calc(100%-14ch-0.5rem)]" : "max-w-full"
        )}
        data-badges
        ref={ref}
      >
        {badges}
      </div>
    </div>
  );
};

const percent = (value: number, total: number): string =>
  `${(value / total) * 100}%`;

export const KIND_LABEL = {
  area: "Screen area",
  drawing: "Drawing",
  paste: "Pasted image",
  pin: "Pinned spot",
  screenshot: "Screenshot",
} as const;

export const FILE_SIZE = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 1,
  notation: "compact",
  style: "unit",
  unit: "byte",
  unitDisplay: "narrow",
});

/** An image's main line: its title, else its note, else what kind of image it is. */
export const imageCaption = (item: ImageItem): string =>
  item.title ?? (item.note === "" ? KIND_LABEL[item.via] : item.note);

export const metaText = (item: ShelfItem): string => {
  const when = whenText(item.createdAt);

  if (item.kind === "text") {
    return item.via === "selection" ? `${when} · from a selection` : when;
  }

  if (item.kind === "file") {
    return `${when} · ${FILE_SIZE.format(item.file.bytes)}`;
  }

  const where = item.source === null ? "" : ` · ${item.source}`;

  return `${when} · ${KIND_LABEL[item.via]}${where}`;
};

/**
 * The line under an item: where it came from on the left, its metadata
 * badges on the right. Without a source the badges keep the line to
 * themselves, still on one line.
 */
export const SourceRow = ({
  badges,
  context,
  onOpenLink,
}: {
  readonly badges: readonly ReactNode[];
  readonly context: ItemContext | null;
  readonly onOpenLink: () => void;
}) => (
  <BadgeLine badges={badges} reach>
    {context === null ? null : (
      <SourceLine context={context} onOpenLink={onOpenLink} />
    )}
  </BadgeLine>
);

/** What an open row shows besides its words: the description, checkable steps and the linked windows. */
export const Expansion = ({
  item,
  onReopenWindow,
  onToggleStep,
}: {
  readonly item: ShelfItem;
  /** Ticks a step; null shows the steps without letting them be ticked. */
  readonly onToggleStep: ((step: Step) => void) | null;
  readonly onReopenWindow: (window: WindowRef) => void;
}) => {
  const description = item.description.trim();
  const steps = filledSteps(item.steps);

  const labelled =
    item.kind === "image" && item.pins.some((pin) => pin.label !== undefined);

  if (
    description === "" &&
    steps.length === 0 &&
    item.windows.length === 0 &&
    !labelled
  ) {
    return null;
  }

  return (
    <div className="flex flex-col gap-2 pt-0.5">
      {labelled && item.kind === "image" ? (
        <PinLegend pins={item.pins} shown={item.pins.length} />
      ) : null}
      {description === "" ? null : (
        <p className="text-muted-foreground text-sm leading-snug break-words whitespace-pre-wrap">
          {description}
        </p>
      )}
      {steps.length === 0 ? null : (
        <StepChecklist onToggle={onToggleStep} steps={item.steps} />
      )}
      {item.windows.length === 0 ? null : (
        <WindowStrip onReopen={onReopenWindow} windows={item.windows} />
      )}
    </div>
  );
};

/** A colour tag shows as a coloured bar along the card's left edge. */
export const TagStripe = ({ item }: { readonly item: ShelfItem }) => {
  const tag = tagHex(item);

  return tag === null ? null : (
    <span
      aria-hidden="true"
      className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-(--tag)"
      style={{ "--tag": tag }}
    />
  );
};

/** A file without a source line carries its badges on the file's own line, not on a line of their own. */
export const placedBadges = (
  item: ShelfItem,
  badges: readonly ReactNode[]
): {
  readonly fileLine: readonly ReactNode[];
  readonly sourceLine: readonly ReactNode[];
} =>
  item.kind === "file" && item.context === null
    ? { fileLine: badges, sourceLine: [] }
    : { fileLine: [], sourceLine: badges };

/** An image at its own proportions with its numbered pins on it; the box around it sizes it. */
export const PinnedImage = ({
  compact,
  item,
}: {
  readonly item: ImageItem;
  readonly compact: boolean;
}) => (
  <>
    <img
      alt={imageCaption(item)}
      className="block h-auto w-full"
      draggable={false}
      height={item.image.heightPx}
      src={insetUrl.attachment(item.image.file)}
      width={item.image.widthPx}
    />
    {item.pins.map((pin, index) => (
      <PinMarker
        height={compact ? 13 : 20}
        // Pins have no identity but their place, which is their number.
        // oxlint-disable-next-line react/no-array-index-key
        key={index}
        left={percent(pin.x, item.image.widthPx)}
        number={index + 1}
        top={percent(pin.y, item.image.heightPx)}
      />
    ))}
  </>
);
