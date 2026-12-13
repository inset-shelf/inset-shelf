import { NOTICE_MS } from "@shared/pill";
import type { PillEvent, PillView } from "@shared/pill";
import { pageKey } from "@shared/recall";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import { createToastWindow, RESHOW_CHECK_MS } from "./toast-window";

const electronState = vi.hoisted(() => {
  const record = { destroyed: false, showInactive: 0, visible: false };

  class FakeWindow {
    readonly webContents = {
      on: (): void => undefined,
      setWindowOpenHandler: (): void => undefined,
    };

    private readonly record = record;

    hide(): void {
      this.alive();
      this.record.visible = false;
    }

    isDestroyed(): boolean {
      return this.record.destroyed;
    }

    isVisible(): boolean {
      this.alive();

      return this.record.visible;
    }

    on(): void {
      this.alive();
    }

    setAlwaysOnTop(): void {
      this.alive();
    }

    setBounds(): void {
      this.alive();
    }

    setIgnoreMouseEvents(): void {
      this.alive();
    }

    setVisibleOnAllWorkspaces(): void {
      this.alive();
    }

    showInactive(): void {
      this.alive();
      this.record.showInactive += 1;
      this.record.visible = true;
    }

    private alive(): void {
      if (this.record.destroyed) {
        throw new TypeError("Object has been destroyed");
      }
    }
  }

  return { FakeWindow, record };
});

// oxlint-disable-next-line anti-slop/no-module-mocking, vitest/prefer-import-in-mock -- createToastWindow builds its own BrowserWindow, and the fake only implements the surface it uses.
vi.mock("electron", () => ({
  app: { isPackaged: true },
  BrowserWindow: electronState.FakeWindow,
  screen: {
    getCursorScreenPoint: () => ({ x: 400, y: 300 }),
    getDisplayNearestPoint: () => ({
      workArea: { height: 900, width: 1440, x: 0, y: 0 },
    }),
  },
  session: {},
}));

const SAVED: PillEvent = {
  title: "Saved to Inbox",
  tone: "done",
  type: "notified",
};

const PLACE = pageKey("https://github.com/acme/app/pull/12");

if (PLACE === null) {
  throw new Error("a pull request is a place");
}

const RECALLED: PillEvent = {
  ids: [],
  label: "GitHub · acme/app #12",
  place: PLACE,
  type: "recalled",
  window: null,
};

const makeToast = (platform: NodeJS.Platform = "darwin") => {
  const views: PillView[] = [];

  const toast = createToastWindow({
    openRecall: () => {},
    openShelf: () => {},
    platform,
    preload: "/preload/toast.cjs",
    recallEnded: () => {},
    receiptEnded: () => {},
    url: "inset://app/toast.html",
  });

  toast.onView((view) => {
    views.push(view);
  });

  return { toast, views };
};

/** What macOS does to the notice when Inset is hidden to hand the keyboard back: no event reaches main. */
const hideNatively = (): void => {
  electronState.record.visible = false;
};

describe(createToastWindow, () => {
  beforeEach(() => {
    vi.useFakeTimers();
    electronState.record.destroyed = false;
    electronState.record.showInactive = 0;
    electronState.record.visible = false;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("puts a notice back on screen when macOS hid its window right after it was shown", () => {
    const { toast, views } = makeToast();

    toast.send(SAVED);
    hideNatively();
    vi.advanceTimersByTime(RESHOW_CHECK_MS);

    expect({
      sentToPage: views.length,
      visible: electronState.record.visible,
    }).toStrictEqual({ sentToPage: 1, visible: true });
  });

  it("leaves the notice's time as it was: it still goes when it would have", () => {
    const { toast } = makeToast();

    toast.send(SAVED);
    hideNatively();
    vi.advanceTimersByTime(NOTICE_MS - 1);

    expect(electronState.record.visible).toBeTruthy();

    vi.advanceTimersByTime(1);

    expect(electronState.record.visible).toBeFalsy();
  });

  it("looks once: a window hidden again later stays hidden", () => {
    const { toast } = makeToast();

    toast.send(SAVED);
    hideNatively();
    vi.advanceTimersByTime(RESHOW_CHECK_MS);
    hideNatively();
    vi.advanceTimersByTime(RESHOW_CHECK_MS * 5);

    expect(electronState.record.visible).toBeFalsy();
  });

  it("shows a notice that stayed on screen only once", () => {
    const { toast } = makeToast();

    toast.send(SAVED);
    vi.advanceTimersByTime(RESHOW_CHECK_MS);

    expect(electronState.record.showInactive).toBe(1);
  });

  it("does not bring back a notice that was clicked", () => {
    const { toast, views } = makeToast();

    toast.send(SAVED);
    toast.send({ seq: views[0]?.seq ?? 0, type: "opened" });
    vi.advanceTimersByTime(RESHOW_CHECK_MS);

    expect(electronState.record.visible).toBeFalsy();
  });

  it("does not bring back a notice whose time ran out", () => {
    const { toast } = makeToast();

    toast.send({ ...SAVED, ms: RESHOW_CHECK_MS / 2 });
    vi.advanceTimersByTime(RESHOW_CHECK_MS);

    expect(electronState.record.visible).toBeFalsy();
  });

  it("does not bring back a notice the shelf's opening took away", () => {
    const { toast } = makeToast();

    toast.send(SAVED);
    toast.send({ type: "shelfShown" });
    vi.advanceTimersByTime(RESHOW_CHECK_MS);

    expect(electronState.record.visible).toBeFalsy();
  });

  it("looks for the notice that replaced another, and only for that one", () => {
    const { toast, views } = makeToast();

    toast.send(SAVED);
    vi.advanceTimersByTime(RESHOW_CHECK_MS / 2);
    toast.send({ ...SAVED, title: "Added to the saved item" });
    hideNatively();
    // The first notice's look would be now: the second's is still to come.
    vi.advanceTimersByTime(RESHOW_CHECK_MS / 2);

    expect(electronState.record.visible).toBeFalsy();

    vi.advanceTimersByTime(RESHOW_CHECK_MS / 2);

    expect({
      sentToPage: views.map((view) => view.kind === "notice" && view.title),
      showInactive: electronState.record.showInactive,
      visible: electronState.record.visible,
    }).toStrictEqual({
      sentToPage: ["Saved to Inbox", "Added to the saved item"],
      showInactive: 3,
      visible: true,
    });
  });

  it("leaves a closed window alone", () => {
    const { toast } = makeToast();

    toast.send(SAVED);
    electronState.record.destroyed = true;

    expect(() => {
      vi.advanceTimersByTime(RESHOW_CHECK_MS);
    }).not.toThrow();
    expect(electronState.record.showInactive).toBe(1);
  });

  it("does not look again for the recall pill", () => {
    const { toast } = makeToast();

    toast.send(RECALLED);
    hideNatively();
    vi.advanceTimersByTime(RESHOW_CHECK_MS);

    expect(electronState.record.visible).toBeFalsy();
  });

  it("does not look again on Windows", () => {
    const { toast } = makeToast("win32");

    toast.send(SAVED);
    hideNatively();
    vi.advanceTimersByTime(RESHOW_CHECK_MS);

    expect(electronState.record.visible).toBeFalsy();
  });
});
