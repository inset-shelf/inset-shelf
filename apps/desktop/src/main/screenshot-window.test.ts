import type { ScreenshotView } from "@shared/contracts";
import {
  cardOnlyBounds,
  rect,
  SCREENSHOT_CARD_WIDTH_DIP,
  SCREENSHOT_COMPOSER_WIDTH_DIP,
  SCREENSHOT_MIN_HEIGHT_DIP,
  SCREENSHOT_PAD_DIP,
  SCREENSHOT_PANE_GAP_DIP,
  screenshotCardHeight,
  screenshotWindowBounds,
} from "@shared/geometry";
import { SectionIdSchema } from "@shared/shelf";
import type { BrowserWindowConstructorOptions } from "electron";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import { createScreenshotWindow } from "./screenshot-window";

const electronState = vi.hoisted(() => {
  const workArea = { height: 900, width: 1440, x: 0, y: 0 };
  const cursor = { x: 400, y: 300 };

  interface FakeCloseEvent {
    readonly preventDefault: () => void;
  }

  type WindowListener = (event?: FakeCloseEvent) => void;

  interface FakeWindowRecord {
    alwaysOnTop: boolean;
    bounds: { height: number; width: number; x: number; y: number };
    destroyed: boolean;
    focusOnShow: boolean;
    focused: boolean;
    listeners: Map<string, Set<WindowListener>>;
    options: BrowserWindowConstructorOptions;
    visible: boolean;
  }

  const records: FakeWindowRecord[] = [];
  const appHide = vi.fn<() => void>();
  const appShow = vi.fn<() => void>();
  let focusOnShow = true;

  class FakeWindow {
    readonly webContents = {
      on: (): void => undefined,
      setWindowOpenHandler: (): void => undefined,
    };

    private readonly record: FakeWindowRecord;

    constructor(options: BrowserWindowConstructorOptions) {
      this.record = {
        alwaysOnTop: false,
        bounds: {
          height: options.height ?? 0,
          width: options.width ?? 0,
          x: 0,
          y: 0,
        },
        destroyed: false,
        focusOnShow,
        focused: false,
        listeners: new Map(),
        options,
        visible: false,
      };
      records.push(this.record);
    }

    blur(): void {
      this.alive();
      this.record.focused = false;
      this.emit("blur");
    }

    destroy(): void {
      this.record.destroyed = true;
    }

    emit(name: string, event?: FakeCloseEvent): void {
      for (const listener of this.record.listeners.get(name) ?? []) {
        listener(event);
      }
    }

    focus(): void {
      this.alive();

      if (this.record.focusOnShow) {
        this.record.focused = true;
        this.emit("focus");
      }
    }

    getBounds() {
      this.alive();

      return { ...this.record.bounds };
    }

    hide(): void {
      this.alive();
      this.record.visible = false;
      this.record.focused = false;
    }

    isAlwaysOnTop(): boolean {
      this.alive();

      return this.record.alwaysOnTop;
    }

    isDestroyed(): boolean {
      return this.record.destroyed;
    }

    isFocused(): boolean {
      this.alive();

      return this.record.focused;
    }

    isVisible(): boolean {
      this.alive();

      return this.record.visible;
    }

    async loadURL(): Promise<void> {
      this.alive();
      await Promise.resolve();
    }

    on(name: string, listener: WindowListener): void {
      const existing = this.record.listeners.get(name) ?? new Set();

      existing.add(listener);
      this.record.listeners.set(name, existing);
    }

    setAlwaysOnTop(on: boolean): void {
      this.alive();
      this.record.alwaysOnTop = on;
    }

    setBounds(next: {
      height: number;
      width: number;
      x: number;
      y: number;
    }): void {
      this.alive();
      this.record.bounds = { ...next };
    }

    setVisibleOnAllWorkspaces(): void {
      this.alive();
    }

    show(): void {
      this.alive();
      this.record.visible = true;
    }

    showInactive(): void {
      this.alive();
      this.record.visible = true;
    }

    private alive(): void {
      if (this.record.destroyed) {
        throw new TypeError("Object has been destroyed");
      }
    }
  }

  return {
    appHide,
    appShow,
    cursor,
    FakeWindow,
    records,
    setFocusOnShow: (value: boolean) => {
      focusOnShow = value;
    },
    workArea,
  };
});

// oxlint-disable-next-line anti-slop/no-module-mocking, vitest/prefer-import-in-mock -- createScreenshotWindow builds its own BrowserWindow, and the fake only implements the surface it uses.
vi.mock("electron", () => ({
  app: {
    hide: electronState.appHide,
    isPackaged: true,
    show: electronState.appShow,
  },
  BrowserWindow: electronState.FakeWindow,
  screen: {
    getAllDisplays: () => [{ workArea: electronState.workArea }],
    getCursorScreenPoint: () => electronState.cursor,
    getDisplayMatching: () => ({ workArea: electronState.workArea }),
    getDisplayNearestPoint: () => ({ workArea: electronState.workArea }),
  },
  session: {},
}));

const SECTION_ID = SectionIdSchema.parse(
  "00000000-0000-4000-8000-000000000001"
);

const makeView = (overrides: Partial<ScreenshotView> = {}): ScreenshotView => ({
  activeSectionId: SECTION_ID,
  heightPx: 400,
  imageUrl: "inset://shot/abc123",
  sections: [{ id: SECTION_ID, name: "Inbox" }],
  seq: 1,
  shortcuts: {
    attachFiles: "Shift+CommandOrControl+U",
    description: "CommandOrControl+D",
    due: "Shift+CommandOrControl+D",
    newDrawing: "Alt+CommandOrControl+N",
    newWindowLink: "Shift+CommandOrControl+L",
    steps: "Shift+CommandOrControl+S",
    takeScreenshot: "Shift+CommandOrControl+P",
    toggleShelf: "Control+Alt+S",
  },
  save: { state: "idle" },
  widthPx: 600,
  ...overrides,
});

describe(createScreenshotWindow, () => {
  beforeEach(() => {
    vi.useFakeTimers();
    electronState.records.length = 0;
    electronState.appHide.mockClear();
    electronState.appShow.mockClear();
    electronState.setFocusOnShow(true);
    electronState.workArea.x = 0;
    electronState.workArea.y = 0;
    electronState.workArea.width = 1440;
    electronState.workArea.height = 900;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("configures a focusable dual-pane window and places it via screenshotWindowBounds", () => {
    const shotWindow = createScreenshotWindow({
      hasOtherVisibleWindow: () => false,
      preload: "/preload/screenshot.cjs",
      url: "inset://app/screenshot.html",
    });

    const [record] = electronState.records;
    const shelfRect = { height: 600, width: 340, x: 1092, y: 150 };
    const view = makeView({ heightPx: 420, widthPx: 560 });

    shotWindow.show(view, shelfRect);

    expect({
      bounds: record?.bounds,
      focused: shotWindow.isFocused(),
      options: record?.options,
      visible: shotWindow.isVisible(),
    }).toMatchObject({
      // At rest the card alone, where it sits in the window with its note pane.
      bounds: cardOnlyBounds(
        screenshotWindowBounds(
          screenshotCardHeight(view.widthPx, view.heightPx),
          rect(shelfRect.x, shelfRect.y, shelfRect.width, shelfRect.height),
          rect(0, 0, 1440, 900)
        )
      ),
      // Shown without the keyboard (src/shared/second-press.ts).
      focused: false,
      options: {
        acceptFirstMouse: true,
        backgroundColor: "#00000000",
        focusable: true,
        frame: false,
        fullscreenable: false,
        hasShadow: false,
        height: SCREENSHOT_MIN_HEIGHT_DIP + 2 * SCREENSHOT_PAD_DIP,
        maximizable: false,
        minimizable: false,
        resizable: false,
        show: false,
        skipTaskbar: true,
        transparent: true,
        width:
          SCREENSHOT_CARD_WIDTH_DIP +
          SCREENSHOT_PANE_GAP_DIP +
          SCREENSHOT_COMPOSER_WIDTH_DIP +
          2 * SCREENSHOT_PAD_DIP,
      },
      visible: true,
    });
  });

  it("holds auto-dismiss while focused, hovered, held, or typing, and hides after 12 s once blurred", () => {
    const shotWindow = createScreenshotWindow({
      hasOtherVisibleWindow: () => false,
      preload: "/preload/screenshot.cjs",
      url: "inset://app/screenshot.html",
    });

    shotWindow.show(makeView(), null);
    // A click gives it the keyboard.
    shotWindow.write(() => {});

    // Focused: advancing past 12s must NOT dismiss.
    vi.advanceTimersByTime(15_000);
    expect(shotWindow.isVisible()).toBeTruthy();

    // Blur while typing: timer does NOT start.
    shotWindow.typing(true);
    shotWindow.dialogParent.blur();
    vi.advanceTimersByTime(15_000);
    expect(shotWindow.isVisible()).toBeTruthy();

    // Stop typing while unfocused and not hovered/held: dismisses after 12s.
    shotWindow.typing(false);
    vi.advanceTimersByTime(11_999);
    expect(shotWindow.isVisible()).toBeTruthy();
    vi.advanceTimersByTime(1);
    expect(shotWindow.isVisible()).toBeFalsy();
    expect(shotWindow.view()).toBeNull();
  });

  it("shows the card alone without the keyboard, and opens its note with it on write()", () => {
    const shotWindow = createScreenshotWindow({
      hasOtherVisibleWindow: () => false,
      preload: "/preload/screenshot.cjs",
      url: "inset://app/screenshot.html",
    });

    const [record] = electronState.records;
    const pushed: (ScreenshotView | null)[] = [];
    const nudge = vi.fn<() => void>();

    shotWindow.onView((view) => {
      pushed.push(view);
    });
    shotWindow.show(makeView(), null);

    const rest = { ...record?.bounds };

    expect({
      appShow: electronState.appShow.mock.calls.length,
      focused: shotWindow.isFocused(),
      writing: shotWindow.isWriting(),
    }).toStrictEqual({ appShow: 0, focused: false, writing: false });

    shotWindow.write(nudge);

    const open = { ...record?.bounds };

    expect({
      cardEdge: (open.x ?? 0) + (open.width ?? 0),
      focused: shotWindow.isFocused(),
      nudged: nudge.mock.calls.length,
      paneOnLeft: (open.width ?? 0) > (rest.width ?? 0),
      writing: pushed.at(-1)?.writing,
    }).toStrictEqual({
      cardEdge: (rest.x ?? 0) + (rest.width ?? 0),
      focused: true,
      nudged: 1,
      paneOnLeft: true,
      writing: true,
    });
  });

  it("cancels auto-dismiss when hover or hold becomes active", () => {
    electronState.setFocusOnShow(false);

    const shotWindow = createScreenshotWindow({
      hasOtherVisibleWindow: () => false,
      preload: "/preload/screenshot.cjs",
      url: "inset://app/screenshot.html",
    });

    shotWindow.show(makeView(), null);

    // Not focused on show: timer started. Hover cancels it.
    vi.advanceTimersByTime(10_000);
    shotWindow.hover(true);
    vi.advanceTimersByTime(10_000);
    expect(shotWindow.isVisible()).toBeTruthy();

    // Hold keeps it open even after hover ends.
    shotWindow.hold();
    shotWindow.hover(false);
    vi.advanceTimersByTime(20_000);
    expect(shotWindow.isVisible()).toBeTruthy();
  });

  it("updates pushed view only while open without moving or refocusing", () => {
    const shotWindow = createScreenshotWindow({
      hasOtherVisibleWindow: () => false,
      preload: "/preload/screenshot.cjs",
      url: "inset://app/screenshot.html",
    });

    const pushed: (ScreenshotView | null)[] = [];

    shotWindow.onView((view) => {
      pushed.push(view);
    });

    const initial = makeView({ seq: 1 });

    const updated = makeView({
      sections: [
        { id: SECTION_ID, name: "Inbox" },
        {
          id: SectionIdSchema.parse("00000000-0000-4000-8000-000000000002"),
          name: "Work",
        },
      ],
      seq: 1,
    });

    shotWindow.update(updated);
    expect(pushed).toStrictEqual([]);

    shotWindow.show(initial, null);
    const boundsBefore = shotWindow.dialogParent.getBounds();

    electronState.appShow.mockClear();
    shotWindow.update(updated);

    expect({
      appShowCalls: electronState.appShow.mock.calls.length,
      boundsAfter: shotWindow.dialogParent.getBounds(),
      pushed,
      view: shotWindow.view(),
    }).toStrictEqual({
      appShowCalls: 0,
      boundsAfter: boundsBefore,
      // At rest the card shows alone (`writing: false`); an update keeps that.
      pushed: [
        { ...initial, writing: false },
        { ...updated, writing: false },
      ],
      view: { ...updated, writing: false },
    });
  });

  it("returns focus on macOS only when focused, returnFocus is true, and no other window is visible", () => {
    let otherVisible = false;

    const shotWindow = createScreenshotWindow({
      hasOtherVisibleWindow: () => otherVisible,
      preload: "/preload/screenshot.cjs",
      url: "inset://app/screenshot.html",
    });

    shotWindow.show(makeView(), null);
    otherVisible = true;
    shotWindow.hide({ returnFocus: true });
    expect(electronState.appHide).not.toHaveBeenCalled();

    shotWindow.show(makeView(), null);
    otherVisible = false;
    shotWindow.hide({ returnFocus: false });
    expect(electronState.appHide).not.toHaveBeenCalled();

    // Given the keyboard by a click: closing gives it back.
    shotWindow.show(makeView(), null);
    shotWindow.write(() => {});
    shotWindow.hide({ returnFocus: true });
    expect(electronState.appHide).toHaveBeenCalledTimes(
      process.platform === "darwin" ? 1 : 0
    );
  });

  it("prevents accidental close and hides instead until allowClose is called", () => {
    const shotWindow = createScreenshotWindow({
      hasOtherVisibleWindow: () => false,
      preload: "/preload/screenshot.cjs",
      url: "inset://app/screenshot.html",
    });

    const [record] = electronState.records;

    shotWindow.show(makeView(), null);
    const preventFirst = vi.fn<() => void>();

    for (const fn of record?.listeners.get("close") ?? []) {
      fn({ preventDefault: preventFirst });
    }

    expect(preventFirst).toHaveBeenCalledOnce();
    expect(shotWindow.isVisible()).toBeFalsy();

    shotWindow.allowClose();
    const preventSecond = vi.fn<() => void>();

    for (const fn of record?.listeners.get("close") ?? []) {
      fn({ preventDefault: preventSecond });
    }

    expect(preventSecond).not.toHaveBeenCalled();
  });

  it("guards isVisible and isFocused when the underlying window is destroyed", () => {
    const shotWindow = createScreenshotWindow({
      hasOtherVisibleWindow: () => false,
      preload: "/preload/screenshot.cjs",
      url: "inset://app/screenshot.html",
    });

    shotWindow.show(makeView(), null);
    shotWindow.dialogParent.destroy();

    expect(shotWindow.isVisible()).toBeFalsy();
    expect(shotWindow.isFocused()).toBeFalsy();
  });
});
