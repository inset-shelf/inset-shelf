import type { NoticeCorner, NoticeTone } from "./contracts";
import type { Rect } from "./geometry";
import type { PlaceKey } from "./recall";
import type { ItemId } from "./shelf";

/**
 * The pill: the small notice window beside the pointer
 * (src/main/toast-window.ts runs it, src/renderer/toast/ draws it). Every
 * state it can be in, what may replace what and which timers run are here,
 * so precedence is tested without Electron. The pill never takes the
 * keyboard.
 */

/** How long a notice stays. */
export const NOTICE_MS = 2500;

/** After the pointer leaves the notice: long enough to come back to it. */
export const AFTER_HOVER_MS = 1200;

/** How long the recall pill stays, unless the pointer holds it. */
export const RECALL_MS = 4000;

/**
 * Open decision 6: the recall pill sits inside the front window's
 * bottom-right corner, away from the next click. "pointer" puts it beside
 * the pointer, as the capture notice.
 */
export const RECALL_AT: "window" | "pointer" = "window";

/** What the pill shows, without where: the runner adds the corner it drew it in. */
export type PillBody =
  | {
      readonly kind: "notice";
      readonly seq: number;
      readonly title: string;
      readonly tone: NoticeTone;
      /** Quiet words after the title: what a key does now, as the receipt's "⇧ ⇧ add a note". */
      readonly hint?: string;
    }
  | {
      readonly kind: "recall";
      readonly seq: number;
      /** Open items from the window in front. */
      readonly count: number;
      /** The window's place in a few words: "GitHub · acme/app #12". */
      readonly label: string;
    };

export type PillView = PillBody & {
  /** The window's corner nearest the pointer, where the pill is drawn. */
  readonly corner: NoticeCorner;
};

interface Notice {
  readonly title: string;
  readonly tone: NoticeTone;
  /** The item a click opens the shelf at. */
  readonly item: ItemId | null;
  /** How long it stays, when not NOTICE_MS: the capture receipt (src/shared/second-press.ts). */
  readonly ms?: number;
  readonly hint?: string;
  /** Main's number for the capture receipt this notice is: its key works until the notice leaves the screen. */
  readonly receipt?: number;
}

export type Shown =
  | { readonly kind: "hidden" }
  | (Notice & { readonly kind: "notice"; readonly hovered: boolean })
  | {
      readonly kind: "recall";
      readonly place: PlaceKey;
      readonly ids: readonly ItemId[];
      readonly label: string;
      /** The window it was shown for, where a click docks the shelf; null when it couldn't be read. */
      readonly window: Rect<"screen"> | null;
      readonly hovered: boolean;
    };

export interface PillState {
  /** The newest pill's number. A click or timer for an older one does nothing. */
  readonly seq: number;
  readonly shown: Shown;
}

export const INITIAL_PILL: PillState = { seq: 0, shown: { kind: "hidden" } };

export type PillEvent =
  /** Main says something done or failed. */
  | {
      readonly type: "notified";
      readonly title: string;
      readonly tone: NoticeTone;
      /** What it says was saved: a click opens the shelf at that item. */
      readonly item?: ItemId | null;
      /** How long it stays, when not NOTICE_MS. */
      readonly ms?: number;
      /** Quiet words after the title. */
      readonly hint?: string;
      /** Main's number for the capture receipt this notice is. */
      readonly receipt?: number;
    }
  | { readonly type: "hover"; readonly on: boolean }
  | { readonly type: "timeout"; readonly seq: number }
  /** A click on the pill's body. */
  | { readonly type: "opened"; readonly seq: number }
  | { readonly type: "shelfShown" }
  /** Open items came from the window in front, which was away long enough (src/shared/recall.ts). */
  | {
      readonly type: "recalled";
      readonly place: PlaceKey;
      readonly ids: readonly ItemId[];
      readonly label: string;
      /** The front window, whose corner the pill sits in; null when it can't be read. */
      readonly window: Rect<"screen"> | null;
    }
  /** The recall pill's close button. */
  | { readonly type: "dismissed"; readonly seq: number }
  /** Any key, from the system-wide hook: the user is typing. */
  | { readonly type: "keyDown" };

export type PillEffect =
  /** Shows the view beside the pointer. */
  | {
      readonly type: "show";
      readonly view: PillBody;
      readonly at: "pointer";
    }
  /** Shows the view inside a window's bottom-right corner, or the screen's without one. */
  | {
      readonly type: "show";
      readonly view: PillBody;
      readonly at: "window";
      readonly window: Rect<"screen"> | null;
    }
  | { readonly type: "hide" }
  /** Replaces the one pending timer. */
  | { readonly type: "timer"; readonly seq: number; readonly ms: number }
  | { readonly type: "stopTimer" }
  /** The pill takes clicks, or lets them through to the window below. */
  | { readonly type: "clicks"; readonly take: boolean }
  | { readonly type: "openShelf"; readonly item: ItemId | null }
  /** The shelf opens beside the window the pill was shown for, filtered to its items: the click itself changes the window in front. */
  | {
      readonly type: "openRecall";
      readonly ids: readonly ItemId[];
      readonly label: string;
      readonly window: Rect<"screen"> | null;
    }
  /** The capture receipt's notice left the screen, however it went: its key no longer writes on it. */
  | { readonly type: "receiptEnded"; readonly receipt: number }
  /** The recall pill went, and how, for when to show the next one. */
  | {
      readonly type: "recallEnded";
      readonly place: PlaceKey;
      readonly how: "opened" | "dismissed" | "ignored";
    };

export interface PillStep {
  readonly state: PillState;
  readonly effects: readonly PillEffect[];
}

const same = (state: PillState): PillStep => ({ effects: [], state });

const hidden = (state: PillState): PillStep => ({
  effects: [{ type: "hide" }, { type: "stopTimer" }],
  state: { ...state, shown: { kind: "hidden" } },
});

/** Hides the recall pill and says how it went; anything else showing just hides. */
const ended = (
  state: PillState,
  how: "opened" | "dismissed" | "ignored"
): PillStep => {
  const { shown } = state;
  const closed = hidden(state);

  return shown.kind === "recall"
    ? {
        effects: [
          ...closed.effects,
          { how, place: shown.place, type: "recallEnded" },
        ],
        state: closed.state,
      }
    : closed;
};

const showRecall = (
  state: PillState,
  event: Extract<PillEvent, { readonly type: "recalled" }>
): PillStep => {
  const seq = state.seq + 1;

  const view: PillBody = {
    count: event.ids.length,
    kind: "recall",
    label: event.label,
    seq,
  };

  return {
    effects: [
      { take: false, type: "clicks" },
      RECALL_AT === "window"
        ? { at: "window", type: "show", view, window: event.window }
        : { at: "pointer", type: "show", view },
      { ms: RECALL_MS, seq, type: "timer" },
    ],
    state: {
      seq,
      shown: {
        hovered: false,
        ids: event.ids,
        kind: "recall",
        label: event.label,
        place: event.place,
        window: event.window,
      },
    },
  };
};

const showNotice = (state: PillState, notice: Notice): PillStep => {
  const seq = state.seq + 1;

  return {
    effects: [
      { take: false, type: "clicks" },
      {
        at: "pointer",
        type: "show",
        view:
          notice.hint === undefined
            ? { kind: "notice", seq, title: notice.title, tone: notice.tone }
            : {
                hint: notice.hint,
                kind: "notice",
                seq,
                title: notice.title,
                tone: notice.tone,
              },
      },
      { ms: notice.ms ?? NOTICE_MS, seq, type: "timer" },
    ],
    state: { seq, shown: { ...notice, hovered: false, kind: "notice" } },
  };
};

type Handler<T extends PillEvent["type"]> = (
  state: PillState,
  event: Extract<PillEvent, { readonly type: T }>
) => PillStep;

const isCurrent = (state: PillState, seq: number): boolean => seq === state.seq;

const arrived = (state: PillState, notice: Notice): PillStep => {
  const { shown } = state;
  const shownNotice = showNotice(state, notice);

  // A recall pill gives way to what the user just did.
  return shown.kind === "recall"
    ? {
        effects: [
          { how: "ignored", place: shown.place, type: "recallEnded" },
          ...shownNotice.effects,
        ],
        state: shownNotice.state,
      }
    : shownNotice;
};

/** The pill's timer, unless the pointer holds it. */
const soon = (state: PillState): readonly PillEffect[] => {
  const { shown } = state;

  const free =
    (shown.kind === "notice" || shown.kind === "recall") && !shown.hovered;

  return free ? [{ ms: AFTER_HOVER_MS, seq: state.seq, type: "timer" }] : [];
};

/** One handler per event, each given only its own event. */
type Handlers = { readonly [T in PillEvent["type"]]: Handler<T> };

const HANDLERS: Handlers = {
  hover: (state, event) => {
    const { shown } = state;

    if (shown.kind !== "notice" && shown.kind !== "recall") {
      return same(state);
    }

    const next: PillState = {
      ...state,
      shown: { ...shown, hovered: event.on },
    };

    return {
      effects: event.on
        ? [{ type: "stopTimer" }, { take: true, type: "clicks" }]
        : [{ take: false, type: "clicks" }, ...soon(next)],
      state: next,
    };
  },

  notified: (state, event) => {
    const notice: Notice = {
      item: event.item ?? null,
      title: event.title,
      tone: event.tone,
    };

    const timed = event.ms === undefined ? notice : { ...notice, ms: event.ms };

    const hinted =
      event.hint === undefined ? timed : { ...timed, hint: event.hint };

    return arrived(
      state,
      event.receipt === undefined
        ? hinted
        : { ...hinted, receipt: event.receipt }
    );
  },

  dismissed: (state, event) =>
    isCurrent(state, event.seq) && state.shown.kind === "recall"
      ? ended(state, "dismissed")
      : same(state),

  // The user is typing: a recall pill steps aside.
  keyDown: (state) =>
    state.shown.kind === "recall" ? ended(state, "ignored") : same(state),

  opened: (state, event) => {
    const { shown } = state;

    if (!isCurrent(state, event.seq)) {
      return same(state);
    }

    if (shown.kind === "recall") {
      const closed = ended(state, "opened");

      return {
        effects: [
          ...closed.effects,
          {
            ids: shown.ids,
            label: shown.label,
            type: "openRecall",
            window: shown.window,
          },
        ],
        state: closed.state,
      };
    }

    if (shown.kind !== "notice") {
      return same(state);
    }

    const closed = hidden(state);

    return {
      effects: [...closed.effects, { item: shown.item, type: "openShelf" }],
      state: closed.state,
    };
  },

  shelfShown: (state) =>
    state.shown.kind === "hidden" ? same(state) : ended(state, "ignored"),

  // A recall pill never replaces a notice.
  recalled: (state, event) =>
    state.shown.kind === "hidden" ? showRecall(state, event) : same(state),

  timeout: (state, event) =>
    isCurrent(state, event.seq) && state.shown.kind !== "hidden"
      ? ended(state, "ignored")
      : same(state),
};

const handle = <T extends PillEvent["type"]>(
  state: PillState,
  event: Extract<PillEvent, { readonly type: T }>
): PillStep => {
  const handler: Handler<T> = HANDLERS[event.type];

  return handler(state, event);
};

/** The receipt a step took off the screen, hidden or replaced; a hover keeps it. */
const receiptGone = (before: PillState, after: PillState): number | null => {
  const { shown } = before;

  if (shown.kind !== "notice" || shown.receipt === undefined) {
    return null;
  }

  return after.seq === before.seq && after.shown.kind === "notice"
    ? null
    : shown.receipt;
};

export const stepPill = (state: PillState, event: PillEvent): PillStep => {
  const step = handle(state, event);
  const receipt = receiptGone(state, step.state);

  return receipt === null
    ? step
    : {
        effects: [...step.effects, { receipt, type: "receiptEnded" }],
        state: step.state,
      };
};
