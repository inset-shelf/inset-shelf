import type { NoticeCorner } from "@shared/contracts";
import {
  noticeBesidePointer,
  noticeInWindowCorner,
  pt,
  rect,
  size,
} from "@shared/geometry";
import type { Point, Rect, Size } from "@shared/geometry";
import { INITIAL_PILL, stepPill } from "@shared/pill";
import type {
  PillBody,
  PillEffect,
  PillEvent,
  PillState,
  PillView,
} from "@shared/pill";
import type { PlaceKey } from "@shared/recall";
import type { ItemId } from "@shared/shelf";
import { BrowserWindow, screen } from "electron";
import type { WebContents } from "electron";

import { harden, secureWebPreferences } from "./window-security";

/** The window is clear; the pill is drawn inside it, hugging the corner nearest the pointer, with room for its shadow. */
const sizeOf = (view: PillBody): Size<"screen"> => {
  if (view.kind === "notice" && view.tone === "failed") {
    return size(360, 72);
  }

  // The capture receipt says where it went and, quietly, what the keys do now.
  return view.kind === "notice" && view.hint !== undefined
    ? size(340, 44)
    : size(260, 44);
};

/**
 * How long after a notice is shown its window is looked at again. On macOS,
 * Quick Capture hands the keyboard back by hiding Inset, and that hide takes
 * the notice of a fast save with it once the system gets to it.
 */
export const RESHOW_CHECK_MS = 100;

export interface ToastWindow {
  readonly webContents: WebContents;
  readonly load: () => Promise<void>;
  /** What happened, for the pill to show, change or hide. See src/shared/pill.ts. */
  readonly send: (event: PillEvent) => void;
  readonly view: () => PillView | null;
  readonly onView: (listener: (view: PillView) => void) => void;
  readonly allowClose: () => void;
}

const ignore = (): void => undefined;

const cornerNear = (
  pointer: Point<"screen">,
  bounds: Rect<"screen">
): NoticeCorner =>
  `${bounds.y >= pointer.y ? "top" : "bottom"}-${bounds.x >= pointer.x ? "left" : "right"}`;

const workAreaAt = (point: Point<"screen">): Rect<"screen"> => {
  const { workArea } = screen.getDisplayNearestPoint(point);

  return rect(workArea.x, workArea.y, workArea.width, workArea.height);
};

export const createToastWindow = (options: {
  readonly preload: string;
  readonly url: string;
  /** The system it runs on, when not this one. */
  readonly platform?: NodeJS.Platform;
  /** A click on the pill: the shelf opens at the item it named. */
  readonly openShelf: (item: ItemId | null) => void;
  /** A click on the recall pill: the shelf opens beside the window the pill was shown for, filtered to its items. */
  readonly openRecall: (
    recalled: Omit<Extract<PillEffect, { type: "openRecall" }>, "type">
  ) => void;
  /** The capture receipt's notice left the screen: its key no longer writes on it. */
  readonly receiptEnded: (receipt: number) => void;
  /** The recall pill went: clicked, closed or left alone. */
  readonly recallEnded: (
    place: PlaceKey,
    how: "opened" | "dismissed" | "ignored"
  ) => void;
}): ToastWindow => {
  let state: PillState = INITIAL_PILL;
  let current: PillView | null = null;
  let timer: NodeJS.Timeout | undefined;
  let reshowCheck: NodeJS.Timeout | undefined;
  let closable = false;
  let listener: (view: PillView) => void = ignore;
  // An event raised while effects run steps after them.
  const queue: PillEvent[] = [];
  let stepping = false;

  const isMac = (options.platform ?? process.platform) === "darwin";

  const window = new BrowserWindow({
    backgroundColor: "#00000000",
    focusable: false,
    frame: false,
    hasShadow: false,
    height: 44,
    resizable: false,
    show: false,
    skipTaskbar: true,
    transparent: true,
    type: isMac ? "panel" : undefined,
    webPreferences: secureWebPreferences(options.preload),
    width: 260,
  });

  window.setAlwaysOnTop(true, "pop-up-menu");
  window.setVisibleOnAllWorkspaces(true, {
    skipTransformProcessType: true,
    visibleOnFullScreen: true,
  });

  // Forwarded moves tell the page when the pointer reaches the pill, which then takes the click.
  const passClicks = (): void => {
    window.setIgnoreMouseEvents(true, { forward: true });
  };

  passClicks();
  harden(window.webContents, "toast");

  window.on("close", (event) => {
    if (!closable) {
      event.preventDefault();
    }
  });

  const draw = (
    view: PillBody,
    bounds: Rect<"screen">,
    corner: NoticeCorner
  ): void => {
    current = { ...view, corner };
    listener(current);
    window.setBounds(bounds);
    window.showInactive();
  };

  const showBesidePointer = (view: PillBody): void => {
    const cursor = screen.getCursorScreenPoint();
    const pointer = pt<"screen">(cursor.x, cursor.y);

    const bounds = noticeBesidePointer(
      pointer,
      sizeOf(view),
      workAreaAt(pointer)
    );

    draw(view, bounds, cornerNear(pointer, bounds));
  };

  /** Inside a window's bottom-right corner, or the screen's under the pointer without one. */
  const showInWindow = (
    view: PillBody,
    target: Rect<"screen"> | null
  ): void => {
    const cursor = screen.getCursorScreenPoint();

    const near =
      target === null
        ? pt<"screen">(cursor.x, cursor.y)
        : pt<"screen">(
            target.x + target.width / 2,
            target.y + target.height / 2
          );

    draw(
      view,
      noticeInWindowCorner(target, sizeOf(view), workAreaAt(near)),
      "bottom-right"
    );
  };

  /**
   * Puts the notice numbered `seq` back on screen if the system hid its window
   * while the pill still shows it. The page and the notice's timer are as they
   * were, and Inset is not brought forward.
   */
  const reshowIfHidden = (seq: number): void => {
    if (
      !window.isDestroyed() &&
      state.seq === seq &&
      state.shown.kind === "notice" &&
      !window.isVisible()
    ) {
      window.showInactive();
    }
  };

  const run = (effect: PillEffect): void => {
    switch (effect.type) {
      case "show": {
        clearTimeout(reshowCheck);

        if (effect.at === "window") {
          showInWindow(effect.view, effect.window);
        } else {
          showBesidePointer(effect.view);
        }

        if (isMac && effect.view.kind === "notice") {
          const { seq } = effect.view;

          reshowCheck = setTimeout(() => {
            reshowIfHidden(seq);
          }, RESHOW_CHECK_MS);
        }

        break;
      }

      case "hide": {
        passClicks();

        if (window.isVisible()) {
          window.hide();
        }

        break;
      }

      case "timer": {
        clearTimeout(timer);
        timer = setTimeout(() => {
          // oxlint-disable-next-line no-use-before-define -- a timer's end is the next event the pill steps through.
          send({ seq: effect.seq, type: "timeout" });
        }, effect.ms);
        break;
      }

      case "stopTimer": {
        clearTimeout(timer);
        break;
      }

      case "clicks": {
        if (effect.take) {
          window.setIgnoreMouseEvents(false);
        } else {
          passClicks();
        }

        break;
      }

      case "openShelf": {
        options.openShelf(effect.item);
        break;
      }

      case "openRecall": {
        options.openRecall(effect);
        break;
      }

      case "receiptEnded": {
        options.receiptEnded(effect.receipt);
        break;
      }

      case "recallEnded": {
        options.recallEnded(effect.place, effect.how);
        break;
      }

      default: {
        break;
      }
    }
  };

  const send = (event: PillEvent): void => {
    queue.push(event);

    if (stepping) {
      return;
    }

    stepping = true;

    try {
      for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
        const step = stepPill(state, next);

        ({ state } = step);

        for (const effect of step.effects) {
          run(effect);
        }
      }
    } finally {
      stepping = false;
    }
  };

  return {
    allowClose: () => {
      closable = true;
    },
    load: async () => {
      await window.loadURL(options.url);
    },
    onView: (next) => {
      listener = next;
    },
    send,
    view: () => current,
    webContents: window.webContents,
  };
};
