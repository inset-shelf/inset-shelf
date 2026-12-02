import {
  Alert02Icon,
  AppWindowMacIcon,
  ArrowRight01Icon,
  Cancel01Icon,
  TextAlignLeftIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "@inset/ui/lib/utils";
import type { NoticeCorner, ToastView } from "@shared/contracts";
import { bindingText, tapOf } from "@shared/keybindings";
import { WHY_MAX } from "@shared/pill";
import { useEffect, useRef } from "react";

import { NOTICE_CLASS, NOTICE_ICON_CLASS } from "@/components/ui/notice";
import { toastBridge } from "@/shared/bridge";
import { tooltipText } from "@/shared/clamp";
import { isMac } from "@/shared/platform";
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

/** A notice without the why field: the whole pill opens the shelf. */
const PlainNotice = ({ view }: { readonly view: NoticeView }) => {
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
      <HugeiconsIcon
        className={cn(NOTICE_ICON_CLASS, "text-muted-foreground -mr-1")}
        icon={ArrowRight01Icon}
        size={12}
      />
    </button>
  );
};

/**
 * A pill with a control at its end, the capture notice's Why or Try again or
 * the recall pill's ×: one row, the words, a short rule, then the control in
 * plain muted ink with no chip behind it. Words and control each reach the
 * pill's edges, so a click anywhere lands on one of them. Pointing at the
 * words tints the whole pill, as a click on them opens the shelf.
 */
const OFFER_PILL =
  "has-[>button:first-child:hover]:bg-accent gap-0 p-0 font-medium";

const OFFER_WORDS =
  "flex min-w-0 flex-1 cursor-default items-center gap-2 self-stretch py-1.5 pr-2.5 pl-3 text-left";

const OFFER_RULE = (
  <span aria-hidden="true" className="bg-border h-3.5 w-px shrink-0" />
);

const OFFER_ACTION =
  "text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 flex shrink-0 cursor-default items-center gap-1.5 self-stretch rounded-full py-1.5 pr-3 pl-2.5 whitespace-nowrap outline-none focus-visible:ring-2";

/**
 * The capture keys as the offer shows them: double Shift in its glyphs on
 * every system, so the pill reads alike on macOS and Windows, and any other
 * keys the system's way. Windows has no glyph for Ctrl, Alt or Win, so a
 * double tap of one reads "Ctrl Ctrl" there, as Keyboard Shortcuts writes it.
 */
const shownKeys = (binding: string): string => {
  const tap = tapOf(binding);

  return tap === null || (tap !== "Shift" && !isMac)
    ? bindingText(binding, isMac)
    : bindingText(binding, true).replaceAll(" ", "");
};

/**
 * A notice with an offer at its end, which the capture keys pressed again
 * take too; the offer names them, and no key when there are none. After a
 * capture its words open the shelf and Why opens the why field. When the why
 * couldn't be written it says so with the words, and Try again writes them
 * again without taking the keyboard.
 */
const OfferNotice = ({
  offer,
  view,
}: {
  readonly offer: "why" | "again";
  readonly view: NoticeView;
}) => {
  const again = offer === "again";
  const label = again ? "Try again" : "Why";

  const keys =
    view.captureKeys === null ? null : bindingText(view.captureKeys, isMac);

  const hint = keys === null ? "" : ` (${keys} again)`;

  return (
    <div
      className={cn(
        NOTICE_CLASS,
        OFFER_PILL,
        "animate-in fade-in-0 zoom-in-95 duration-150"
      )}
      key={view.seq}
      role={again ? "alert" : undefined}
      {...hover}
    >
      <button
        className={OFFER_WORDS}
        onClick={() => {
          api.open(view.seq);
        }}
        title={tooltipText(`${view.title}\nClick to open the shelf`)}
        type="button"
      >
        <NoticeIcon failed={view.tone === "failed"} />
        <span className={again ? "line-clamp-2" : "truncate"}>
          {view.title}
        </span>
      </button>
      {OFFER_RULE}
      <button
        aria-label={`${label}${hint}`}
        className={OFFER_ACTION}
        onClick={() => {
          api.why(view.seq);
        }}
        title={
          again
            ? `Save these words again${hint}`
            : `Say why this matters${hint}`
        }
        type="button"
      >
        {label}
        {view.captureKeys === null ? null : (
          <kbd
            aria-hidden="true"
            className="text-muted-foreground font-sans text-xs tracking-tight"
          >
            {shownKeys(view.captureKeys)}
          </kbd>
        )}
      </button>
    </div>
  );
};

/**
 * One line for why the capture matters. The caret and placeholder show only
 * once the window has the keyboard, so nobody types at a field that can't
 * hear them. Return saves, Esc throws the words away; main decides the rest,
 * and on Return it takes the keyboard back to the app in front at once.
 */
const WhyField = ({
  phase,
  seq,
}: {
  readonly phase: "taking" | "typing";
  readonly seq: number;
}) => {
  const input = useRef<HTMLInputElement>(null);
  const typing = phase === "typing";

  useEffect(() => {
    input.current?.focus();

    // Ready only when the window itself has the keyboard; a focused input in an unfocused window hears nothing.
    const ready = (): void => {
      if (document.hasFocus() && document.activeElement === input.current) {
        api.whyReady(seq);
      }
    };

    ready();
    window.addEventListener("focus", ready);

    return () => {
      window.removeEventListener("focus", ready);
    };
  }, [seq]);

  return (
    <label
      className={cn(
        NOTICE_CLASS,
        "w-full cursor-text font-medium",
        typing && "ring-ring/40 ring-2"
      )}
    >
      <HugeiconsIcon
        className={cn(NOTICE_ICON_CLASS, "text-muted-foreground")}
        icon={TextAlignLeftIcon}
        size={14}
      />
      <input
        aria-label="Why this matters"
        className={cn(
          "placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent outline-none",
          !typing && "caret-transparent"
        )}
        maxLength={WHY_MAX}
        onChange={(event) => {
          api.whyInput({ seq, text: event.currentTarget.value });
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) {
            return;
          }

          if (event.key === "Enter") {
            event.preventDefault();
            api.saveWhy({ seq, text: event.currentTarget.value });
          } else if (event.key === "Escape") {
            event.preventDefault();
            api.cancelWhy(seq);
          }
        }}
        placeholder={typing ? "Why this matters" : ""}
        ref={input}
        spellCheck={false}
        type="text"
      />
      <span
        aria-hidden="true"
        className={cn(
          "text-muted-foreground shrink-0 text-xs",
          !typing && "invisible"
        )}
      >
        ↩
      </span>
    </label>
  );
};

/**
 * The words after Return, on their way to the disk. Nothing here can take a
 * key: the keyboard is back with the app in front.
 */
const WhySaving = ({ text }: { readonly text: string }) => (
  <output className={cn(NOTICE_CLASS, "w-full font-medium")}>
    <HugeiconsIcon
      className={cn(NOTICE_ICON_CLASS, "text-muted-foreground")}
      icon={TextAlignLeftIcon}
      size={14}
    />
    <span className="text-muted-foreground min-w-0 flex-1 truncate">
      {text}
    </span>
    <span className="text-muted-foreground shrink-0 text-xs">Saving…</span>
  </output>
);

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
      OFFER_PILL,
      "animate-in fade-in-0 duration-300"
    )}
    key={view.seq}
    {...hover}
  >
    <button
      className={OFFER_WORDS}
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
    {OFFER_RULE}
    <button
      aria-label="Don’t show for this place again"
      className={OFFER_ACTION}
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

const WhySaved = () => (
  <output
    className={cn(
      NOTICE_CLASS,
      "animate-in fade-in-0 font-medium duration-150"
    )}
  >
    <NoticeIcon failed={false} />
    <span className="truncate">Why saved</span>
  </output>
);

/**
 * The small pill beside the pointer. It confirms a capture made while the
 * shelf was hidden, or says a copy failed, without taking focus; a click on it
 * opens the shelf there. A capture's notice can become a one-line field for
 * why it matters, which then has the keyboard until Return, Esc or a click
 * elsewhere; what follows Return (Saving…, Why saved, or the words offered
 * again) never has it. The same window says, unasked, how many open items came from
 * the window in front.
 */
export const ToastApp = () => {
  const view = usePushedView(load, subscribe, null);

  if (view === null) {
    return null;
  }

  const content = (() => {
    if (view.kind === "notice") {
      return view.offer === null ? (
        <PlainNotice view={view} />
      ) : (
        <OfferNotice offer={view.offer} view={view} />
      );
    }

    if (view.kind === "recall") {
      return <RecallPill view={view} />;
    }

    if (view.phase === "saving") {
      return <WhySaving text={view.text} />;
    }

    return view.phase === "saved" ? (
      <WhySaved />
    ) : (
      <WhyField key={view.seq} phase={view.phase} seq={view.seq} />
    );
  })();

  return (
    <main
      aria-live="polite"
      className={cn("flex h-svh w-svw p-2", PLACE[view.corner])}
    >
      {content}
    </main>
  );
};
