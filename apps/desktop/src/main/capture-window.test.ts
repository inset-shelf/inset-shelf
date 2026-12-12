import type { CaptureView } from "@shared/contracts";
import {
  CAPTURE_MIN_HEIGHT_DIP,
  CAPTURE_SHADOW_PAD_DIP,
  CAPTURE_WIDTH_DIP,
  captureWindowBounds,
  rect,
} from "@shared/geometry";
import { SectionIdSchema } from "@shared/shelf";
import type { BrowserWindowConstructorOptions } from "electron";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { createCaptureWindow, showOnThisSpace } from "./capture-window";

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
    focused: boolean;
    listeners: Map<string, Set<WindowListener>>;
    options: BrowserWindowConstructorOptions;
    visible: boolean;
  }

  const records: FakeWindowRecord[] = [];
  /** What the windows and Inset's input did, in order. */
  const steps: string[] = [];
  const appHide = vi.fn<() => void>();
  const appShow = vi.fn<() => void>();
  /** Inset is hidden when Quick Capture opens, as after the shelf hands the keyboard back. */
  const appIsHidden = vi.fn<() => boolean>(() => true);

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
      steps.push("focus");
      this.record.focused = true;
      this.emit("focus");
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
      steps.push("show");
      this.record.visible = true;
    }

    showInactive(): void {
      this.alive();
      steps.push("showInactive");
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
    appIsHidden,
    appShow,
    cursor,
    FakeWindow,
    records,
    steps,
    workArea,
  };
});

// oxlint-disable-next-line anti-slop/no-module-mocking, vitest/prefer-import-in-mock -- createCaptureWindow builds its own BrowserWindow, and the fake only implements the surface it uses.
vi.mock("electron", () => ({
  app: {
    hide: electronState.appHide,
    isHidden: electronState.appIsHidden,
    isPackaged: true,
    show: electronState.appShow,
  },
  BrowserWindow: electronState.FakeWindow,
  screen: {
    getCursorScreenPoint: () => electronState.cursor,
    getDisplayMatching: () => ({ workArea: electronState.workArea }),
    getDisplayNearestPoint: () => ({ workArea: electronState.workArea }),
  },
  session: {},
}));

const SECTION_ID = SectionIdSchema.parse(
  "00000000-0000-4000-8000-000000000001"
);

const makeView = (overrides: Partial<CaptureView> = {}): CaptureView => ({
  activeSectionId: SECTION_ID,
  sections: [{ id: SECTION_ID, name: "Inbox" }],
  selection: null,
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
  ...overrides,
});

describe(createCaptureWindow, () => {
  beforeEach(() => {
    electronState.records.length = 0;
    electronState.steps.length = 0;
    electronState.appHide.mockClear();
    electronState.appShow.mockClear();
    electronState.workArea.x = 0;
    electronState.workArea.y = 0;
    electronState.workArea.width = 1440;
    electronState.workArea.height = 900;
  });

  it("configures a focusable transparent floating panel and places it via captureWindowBounds", () => {
    const capture = createCaptureWindow({
      hasOtherVisibleWindow: () => false,
      nudge: () => {},
      preload: "/preload/capture.cjs",
      url: "inset://app/capture.html",
    });

    const [record] = electronState.records;
    const pushed: (CaptureView | null)[] = [];

    capture.onView((view) => {
      pushed.push(view);
    });

    const view = makeView();

    capture.show(view);

    expect({
      appShowCalls: electronState.appShow.mock.calls.length,
      bounds: record?.bounds,
      focused: capture.isFocused(),
      options: record?.options,
      pushed,
      view: capture.view(),
      visible: capture.isVisible(),
    }).toMatchObject({
      appShowCalls: process.platform === "darwin" ? 1 : 0,
      bounds: captureWindowBounds(
        CAPTURE_MIN_HEIGHT_DIP,
        rect(0, 0, 1440, 900)
      ),
      focused: true,
      options: {
        acceptFirstMouse: true,
        backgroundColor: "#00000000",
        focusable: true,
        frame: false,
        fullscreenable: false,
        hasShadow: false,
        height: CAPTURE_MIN_HEIGHT_DIP,
        maximizable: false,
        minimizable: false,
        resizable: false,
        show: false,
        skipTaskbar: true,
        transparent: true,
        width: CAPTURE_WIDTH_DIP + 2 * CAPTURE_SHADOW_PAD_DIP,
      },
      pushed: [view],
      view,
      visible: true,
    });
  });

  it("updates the pushed view only while open without moving or refocusing", () => {
    const capture = createCaptureWindow({
      hasOtherVisibleWindow: () => false,
      nudge: () => {},
      preload: "/preload/capture.cjs",
      url: "inset://app/capture.html",
    });

    const pushed: (CaptureView | null)[] = [];

    capture.onView((view) => {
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

    capture.update(updated);
    expect(pushed).toStrictEqual([]);
    expect(capture.view()).toBeNull();

    capture.show(initial);
    const boundsBefore = capture.dialogParent.getBounds();

    electronState.appShow.mockClear();
    capture.update(updated);

    expect({
      appShowCalls: electronState.appShow.mock.calls.length,
      boundsAfter: capture.dialogParent.getBounds(),
      pushed,
      view: capture.view(),
    }).toStrictEqual({
      appShowCalls: 0,
      boundsAfter: boundsBefore,
      pushed: [initial, updated],
      view: updated,
    });
  });

  it("anchors x and y on fitHeight and shifts y up only when overflowing the bottom of workArea", () => {
    const capture = createCaptureWindow({
      hasOtherVisibleWindow: () => false,
      nudge: () => {},
      preload: "/preload/capture.cjs",
      url: "inset://app/capture.html",
    });

    capture.fitHeight(180);
    capture.show(makeView());

    const afterShow = capture.dialogParent.getBounds();

    expect(afterShow.height).toBe(180);

    capture.fitHeight(240);
    const grown = capture.dialogParent.getBounds();

    expect(grown).toStrictEqual({ ...afterShow, height: 240 });

    // Move near the bottom so growing would overflow workArea.height (900).
    capture.dialogParent.setBounds({ ...grown, y: 780 });
    capture.fitHeight(260);
    const clamped = capture.dialogParent.getBounds();

    expect(clamped).toStrictEqual({
      ...grown,
      height: 260,
      y: 640,
    });
  });

  it("hides on blur without returning focus only when there is no selection and no draft", () => {
    const capture = createCaptureWindow({
      hasOtherVisibleWindow: () => false,
      nudge: () => {},
      preload: "/preload/capture.cjs",
      url: "inset://app/capture.html",
    });

    const [record] = electronState.records;

    capture.show(makeView({ selection: null }));

    for (const fn of record?.listeners.get("blur") ?? []) {
      fn();
    }

    expect({
      appHideCalls: electronState.appHide.mock.calls.length,
      view: capture.view(),
      visible: capture.isVisible(),
    }).toStrictEqual({
      appHideCalls: 0,
      view: null,
      visible: false,
    });

    // With a draft, blur keeps the window open.
    capture.show(makeView({ selection: null }));
    capture.setHasDraft(true);

    for (const fn of record?.listeners.get("blur") ?? []) {
      fn();
    }

    expect(capture.isVisible()).toBeTruthy();

    // With a selection, blur keeps the window open even without a draft.
    capture.setHasDraft(false);
    capture.show(
      makeView({
        selection: { context: null, text: "Selected text" },
      })
    );

    for (const fn of record?.listeners.get("blur") ?? []) {
      fn();
    }

    expect(capture.isVisible()).toBeTruthy();
  });

  it("stays open on blur while another window works for it, as Link Window…'s picker", () => {
    let held = true;

    const capture = createCaptureWindow({
      hasOtherVisibleWindow: () => false,
      heldOpen: () => held,
      nudge: () => {},
      preload: "/preload/capture.cjs",
      url: "inset://app/capture.html",
    });

    const [record] = electronState.records;

    capture.show(makeView({ selection: null }));

    for (const fn of record?.listeners.get("blur") ?? []) {
      fn();
    }

    expect(capture.isVisible()).toBeTruthy();

    held = false;

    for (const fn of record?.listeners.get("blur") ?? []) {
      fn();
    }

    expect(capture.isVisible()).toBeFalsy();
  });

  it("ignores a blur after hide and does not re-notify the view listener", () => {
    const capture = createCaptureWindow({
      hasOtherVisibleWindow: () => false,
      nudge: () => {},
      preload: "/preload/capture.cjs",
      url: "inset://app/capture.html",
    });

    const [record] = electronState.records;
    const pushed: (CaptureView | null)[] = [];

    capture.onView((view) => {
      pushed.push(view);
    });

    capture.show(makeView());
    capture.hide({ returnFocus: false });

    for (const fn of record?.listeners.get("blur") ?? []) {
      fn();
    }

    expect({
      appHideCalls: electronState.appHide.mock.calls.length,
      pushed: pushed.length,
      view: capture.view(),
      visible: capture.isVisible(),
    }).toStrictEqual({
      appHideCalls: 0,
      pushed: 2,
      view: null,
      visible: false,
    });
  });

  it("resets the draft flag on show so an empty capture after a drafted one closes on blur", () => {
    const capture = createCaptureWindow({
      hasOtherVisibleWindow: () => false,
      nudge: () => {},
      preload: "/preload/capture.cjs",
      url: "inset://app/capture.html",
    });

    const [record] = electronState.records;

    capture.show(makeView());
    capture.setHasDraft(true);
    capture.show(makeView({ seq: 2 }));

    for (const fn of record?.listeners.get("blur") ?? []) {
      fn();
    }

    expect({
      view: capture.view(),
      visible: capture.isVisible(),
    }).toStrictEqual({ view: null, visible: false });
  });

  it("survives a blur right after an explicit screenshot-flow hide", () => {
    const capture = createCaptureWindow({
      hasOtherVisibleWindow: () => false,
      nudge: () => {},
      preload: "/preload/capture.cjs",
      url: "inset://app/capture.html",
    });

    const [record] = electronState.records;

    capture.show(makeView());
    capture.setHasDraft(true);
    capture.hide({ returnFocus: false });

    expect(() => {
      for (const fn of record?.listeners.get("blur") ?? []) {
        fn();
      }
    }).not.toThrow();
    expect({
      appHideCalls: electronState.appHide.mock.calls.length,
      view: capture.view(),
    }).toStrictEqual({ appHideCalls: 0, view: null });

    // Reopening with a draft afterwards starts clean again.
    capture.show(makeView({ seq: 2 }));
    capture.setHasDraft(true);

    for (const fn of record?.listeners.get("blur") ?? []) {
      fn();
    }

    expect(capture.isVisible()).toBeTruthy();
  });

  it("returns focus on macOS only when focused, returnFocus is true, and no other Inset window is visible", () => {
    let otherVisible = false;

    const capture = createCaptureWindow({
      hasOtherVisibleWindow: () => otherVisible,
      nudge: () => {},
      preload: "/preload/capture.cjs",
      url: "inset://app/capture.html",
    });

    capture.show(makeView());
    otherVisible = true;
    capture.hide({ returnFocus: true });
    expect(electronState.appHide).not.toHaveBeenCalled();

    capture.show(makeView());
    otherVisible = false;
    capture.hide({ returnFocus: false });
    expect(electronState.appHide).not.toHaveBeenCalled();

    capture.show(makeView());
    capture.hide({ returnFocus: true });
    expect(electronState.appHide).toHaveBeenCalledTimes(
      process.platform === "darwin" ? 1 : 0
    );
  });

  it("sends an input of Inset's own before it shows or comes forward, as Windows gives the keyboard only to the program whose input was last", () => {
    const capture = createCaptureWindow({
      hasOtherVisibleWindow: () => false,
      nudge: () => {
        electronState.steps.push("nudge");
      },
      preload: "/preload/capture.cjs",
      url: "inset://app/capture.html",
    });

    capture.show(makeView());
    const shown = [...electronState.steps];

    electronState.steps.length = 0;
    capture.focus();

    const order =
      process.platform === "darwin"
        ? ["nudge", "showInactive", "show", "focus"]
        : ["nudge", "show", "focus"];

    expect({ cameForward: electronState.steps, shown }).toStrictEqual({
      cameForward: order,
      shown: order,
    });
  });

  it("prevents accidental close and hides instead until allowClose is called", () => {
    const capture = createCaptureWindow({
      hasOtherVisibleWindow: () => false,
      nudge: () => {},
      preload: "/preload/capture.cjs",
      url: "inset://app/capture.html",
    });

    const [record] = electronState.records;

    capture.show(makeView());
    const preventFirst = vi.fn<() => void>();

    for (const fn of record?.listeners.get("close") ?? []) {
      fn({ preventDefault: preventFirst });
    }

    expect(preventFirst).toHaveBeenCalledOnce();
    expect(capture.isVisible()).toBeFalsy();

    capture.allowClose();
    const preventSecond = vi.fn<() => void>();

    for (const fn of record?.listeners.get("close") ?? []) {
      fn({ preventDefault: preventSecond });
    }

    expect(preventSecond).not.toHaveBeenCalled();
  });

  it("guards isVisible and isFocused when the underlying window is destroyed", () => {
    const capture = createCaptureWindow({
      hasOtherVisibleWindow: () => false,
      nudge: () => {},
      preload: "/preload/capture.cjs",
      url: "inset://app/capture.html",
    });

    capture.show(makeView());
    capture.dialogParent.destroy();

    expect(capture.isVisible()).toBeFalsy();
    expect(capture.isFocused()).toBeFalsy();
  });
});

/** A window for showOnThisSpace that records what it was asked to do. */
const fakePanel = (steps: string[]) => ({
  focus: () => {
    steps.push("focus");
  },
  setVisibleOnAllWorkspaces: (
    on: boolean,
    options?: { visibleOnFullScreen?: boolean }
  ) => {
    steps.push(
      `everySpace:${String(on)}:${String(options?.visibleOnFullScreen)}`
    );
  },
  show: () => {
    steps.push("show");
  },
  showInactive: () => {
    steps.push("showInactive");
  },
});

describe(showOnThisSpace, () => {
  it("on macOS puts the panel on this Space before a hidden Inset is unhidden, so macOS doesn't switch to another Space", () => {
    const steps: string[] = [];

    showOnThisSpace(fakePanel(steps), {
      appHidden: () => true,
      mac: true,
      unhideApp: () => {
        steps.push("unhideApp");
      },
    });

    expect(steps).toStrictEqual([
      "everySpace:true:true",
      "showInactive",
      "unhideApp",
      "show",
      "focus",
    ]);
  });

  it("on macOS leaves an Inset that isn't hidden as it is", () => {
    const steps: string[] = [];

    showOnThisSpace(fakePanel(steps), {
      appHidden: () => false,
      mac: true,
      unhideApp: () => {
        steps.push("unhideApp");
      },
    });

    expect(steps).toStrictEqual([
      "everySpace:true:true",
      "showInactive",
      "show",
      "focus",
    ]);
  });

  it("on Windows only shows and focuses, as before", () => {
    const steps: string[] = [];

    showOnThisSpace(fakePanel(steps), {
      appHidden: () => true,
      mac: false,
      unhideApp: () => {
        steps.push("unhideApp");
      },
    });

    expect(steps).toStrictEqual(["show", "focus"]);
  });
});
