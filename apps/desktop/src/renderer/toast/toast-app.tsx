import {
  Alert02Icon,
  AppWindowMacIcon,
  ArrowRight01Icon,
  Cancel01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "@inset/ui/lib/utils";
import type { NoticeCorner, ToastView } from "@shared/contracts";

import { NOTICE_CLASS, NOTICE_ICON_CLASS } from "@/components/ui/notice";
import { toastBridge } from "@/shared/bridge";
import { tooltipText } from "@/shared/clamp";
import { usePushedView } from "@/shared/use-pushed-view";

const api = toastBridge();

const load = async (): Promise<ToastView | null> => await api.getView();

const subscribe = (listener: (view: ToastView | null) => void) =>
  api.on("view", listener);

const PLACE: Readonly<Record<NoticeCorner, string>> = {
  "bottom-left": "items-end justify-start",
  "bottom-right": "items-end justify-end",
  "top-left": "items-start justify-start",
  "top-right": "items-start justify-end",
};

const hover = {
  onMouseEnter: () => {
    api.hover(true);
  },
  onMouseLeave: () => {
    api.hover(false);
  },
};

type NoticeView = Extract<ToastView, { readonly kind: "notice" }>;

const NoticeIcon = ({ failed }: { readonly failed: boolean }) => (
  <HugeiconsIcon
    className={cn(NOTICE_ICON_CLASS, failed ? "text-destructive" : "text-pin")}
    icon={failed ? Alert02Icon : Tick02Icon}
    size={14}
    strokeWidth={2}
  />
);

/** A notice: the whole pill opens the shelf. */
const Notice = ({ view }: { readonly view: NoticeView }) => {
  const failed = view.tone === "failed";

  return (
    <button
      className={cn(
        NOTICE_CLASS,
        "animate-in fade-in-0 zoom-in-95 hover:bg-accent cursor-default text-left font-medium duration-150"
      )}
      key={view.seq}
      onClick={() => {
        api.open(view.seq);
      }}
      {...hover}
      title={tooltipText(`${view.title}\nClick to open the shelf`)}
      type="button"
    >
      <NoticeIcon failed={failed} />
      <span className={failed ? "line-clamp-2" : "truncate"}>{view.title}</span>
      {view.hint === undefined ? null : (
        <span className="text-muted-foreground shrink-0 font-normal">
          {view.hint}
        </span>
      )}
      <HugeiconsIcon
        className={cn(NOTICE_ICON_CLASS, "text-muted-foreground -mr-1")}
        icon={ArrowRight01Icon}
        size={12}
      />
    </button>
  );
};

/**
 * The recall pill's row: the words, a short rule, then × in plain muted ink
 * with no chip behind it. Words and × each reach the pill's edges, so a click
 * anywhere lands on one of them. Pointing at the words tints the whole pill,
 * as a click on them opens the shelf.
 */
const RECALL_PILL =
  "has-[>button:first-child:hover]:bg-accent gap-0 p-0 font-medium";

const RECALL_WORDS =
  "flex min-w-0 flex-1 cursor-default items-center gap-2 self-stretch py-1.5 pr-2.5 pl-3 text-left";

const RECALL_RULE = (
  <span aria-hidden="true" className="bg-border h-3.5 w-px shrink-0" />
);

const RECALL_CLOSE =
  "text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 flex shrink-0 cursor-default items-center gap-1.5 self-stretch rounded-full py-1.5 pr-3 pl-2.5 whitespace-nowrap outline-none focus-visible:ring-2";

type RecallView = Extract<ToastView, { readonly kind: "recall" }>;

/** "3 items from here": the open items from the window in front. */
const fromHere = (count: number): string =>
  count === 1 ? "1 item from here" : `${count} items from here`;

/** "12 items from Figma – Login", at most a tooltip long. */
const fromPlace = (view: RecallView): string =>
  tooltipText(
    `${view.count === 1 ? "1 item" : `${view.count} items`} from ${view.label}`
  );

/**
 * The recall pill, in the front window's corner: unasked, so quieter than
 * the capture notice (a muted mark, no zoom). Its words open the shelf
 * filtered to those items; × keeps this place quiet from now on.
 */
const RecallPill = ({ view }: { readonly view: RecallView }) => (
  <div
    className={cn(
      NOTICE_CLASS,
      RECALL_PILL,
      "animate-in fade-in-0 duration-300"
    )}
    key={view.seq}
    {...hover}
  >
    <button
      className={RECALL_WORDS}
      // Names the place, as the tooltip does: "12 items from Figma – Login".
      aria-label={fromPlace(view)}
      onClick={() => {
        api.open(view.seq);
      }}
      title={fromPlace(view)}
      type="button"
    >
      <HugeiconsIcon
        className={cn(NOTICE_ICON_CLASS, "text-muted-foreground")}
        icon={AppWindowMacIcon}
        size={14}
      />
      <span className="truncate">{fromHere(view.count)}</span>
    </button>
    {RECALL_RULE}
    <button
      aria-label="Don’t show for this place again"
      className={RECALL_CLOSE}
      onClick={() => {
        api.dismiss(view.seq);
      }}
      title="Don’t show for this place again"
      type="button"
    >
      <HugeiconsIcon icon={Cancel01Icon} size={12} />
    </button>
  </div>
);

/**
 * The small pill beside the pointer. It confirms a capture made while the
 * shelf was hidden, or says a copy failed, without taking focus; a click on it
 * opens the shelf there. The same window says, unasked, how many open items
 * came from the window in front.
 */
export const ToastApp = () => {
  const view = usePushedView(load, subscribe, null);

  if (view === null) {
    return null;
  }

  return (
    <main
      aria-live="polite"
      className={cn("flex h-svh w-svw p-2", PLACE[view.corner])}
    >
      {view.kind === "notice" ? (
        <Notice view={view} />
      ) : (
        <RecallPill view={view} />
      )}
    </main>
  );
};
