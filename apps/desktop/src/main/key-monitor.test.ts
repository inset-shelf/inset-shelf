import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { createKeyMonitor } from "./key-monitor";

const hook = vi.hoisted(() => {
  type Listener = (event: {
    keycode: number;
    metaKey?: boolean;
    ctrlKey?: boolean;
    altKey?: boolean;
  }) => void;

  const listeners = new Map<string, Listener[]>();

  return {
    emit: (name: string, keycode: number): void => {
      for (const listener of listeners.get(name) ?? []) {
        listener({ keycode });
      }
    },
    listeners,
    on: (name: string, listener: Listener): void => {
      listeners.set(name, [...(listeners.get(name) ?? []), listener]);
    },
  };
});

// oxlint-disable-next-line anti-slop/no-module-mocking, vitest/prefer-import-in-mock -- the monitor hooks the system's keys; the fake hands it key events by code.
vi.mock("uiohook-napi", () => ({
  UiohookKey: {
    Alt: 56,
    AltRight: 3640,
    C: 46,
    Ctrl: 29,
    CtrlRight: 3613,
    F24: 118,
    Insert: 3666,
    Meta: 3675,
    MetaRight: 3676,
    NumpadInsert: 0xee_52,
    Shift: 42,
    ShiftRight: 54,
    A: 30,
  },
  uIOhook: {
    keyTap: vi.fn<() => void>(),
    keyToggle: vi.fn<() => void>(),
    on: hook.on,
    start: vi.fn<() => void>(),
    stop: vi.fn<() => void>(),
  },
}));

const SHIFT = 42;
const A = 30;
const META = 3675;
const C = 46;

/** The copy Inset sends, as the hook sees it on this system: Cmd+C on a Mac, Ctrl+Insert elsewhere. */
const echoCopy = (): void => {
  const [modifier, key] =
    process.platform === "darwin" ? [META, C] : [29, 3666];

  hook.emit("keydown", modifier);
  hook.emit("keydown", key);
  hook.emit("keyup", key);
  hook.emit("keyup", modifier);
};

const tap = (keycode: number): void => {
  hook.emit("keydown", keycode);
  hook.emit("keyup", keycode);
};

/** The clock the monitor reads, moved on by each key. */
const clock = { now: 1000 };

/** A key tapped a moment after the last. */
const later = (keycode: number): void => {
  clock.now += 120;
  tap(keycode);
};

/** A monitor for the Shift double tap, with `secondKey` as Write a note on the last capture. */
const monitor = (secondKey: "Shift" | "Command" | null) => {
  const capture = vi.fn<() => void>();
  const write = vi.fn<() => void>();
  const keys = createKeyMonitor();

  keys.setTaps(new Map([["Shift", capture]]));
  keys.setSecondKey(secondKey, write);

  return { capture, keys, write };
};

describe("the second key (#167, direction D)", () => {
  beforeEach(() => {
    hook.listeners.clear();
    clock.now = 1000;
    vi.spyOn(Date, "now").mockReturnValue(clock.now);
  });

  it("Shift ×3: the third tap writes, and a fourth starts no new capture", () => {
    const { capture, write } = monitor("Shift");

    later(SHIFT);
    later(SHIFT);
    expect(capture).toHaveBeenCalledOnce();

    later(SHIFT);
    expect(write).toHaveBeenCalledOnce();

    later(SHIFT);
    expect(capture).toHaveBeenCalledOnce();
  });

  it("never counts Shift held for a capital after the capture", () => {
    const { write } = monitor("Shift");

    later(SHIFT);
    later(SHIFT);
    clock.now += 120;
    hook.emit("keydown", SHIFT);
    hook.emit("keydown", A);
    hook.emit("keyup", A);
    hook.emit("keyup", SHIFT);

    expect(write).not.toHaveBeenCalled();
  });

  it("is over once another key comes first", () => {
    const { write } = monitor("Shift");

    later(SHIFT);
    later(SHIFT);
    later(A);
    later(SHIFT);

    expect(write).not.toHaveBeenCalled();
  });

  it("is not ended by the copy Inset sends itself", () => {
    const { keys, write } = monitor("Shift");

    later(SHIFT);
    later(SHIFT);
    keys.copy();
    echoCopy();
    later(SHIFT);

    expect(write).toHaveBeenCalledOnce();
  });

  it("is over once the mouse is pressed: a selection dragged, then Double Shift again, is a new capture", () => {
    const { capture, write } = monitor("Shift");

    later(SHIFT);
    later(SHIFT);
    hook.emit("mousedown", 0);
    later(SHIFT);
    later(SHIFT);

    expect({
      captures: capture.mock.calls.length,
      writes: write.mock.calls.length,
    }).toStrictEqual({ captures: 2, writes: 0 });
  });

  it("still hears Shift+C typed right after the copy, which ends the watch", () => {
    const { keys, write } = monitor("Shift");

    later(SHIFT);
    later(SHIFT);
    keys.copy();
    echoCopy();
    hook.emit("keydown", SHIFT);
    hook.emit("keydown", C);
    hook.emit("keyup", C);
    hook.emit("keyup", SHIFT);

    expect(write).not.toHaveBeenCalled();
  });

  it("hears a Command tap of the user's right after the copy", () => {
    const { keys, write } = monitor("Command");

    later(SHIFT);
    later(SHIFT);
    keys.copy();
    echoCopy();
    hook.emit("keydown", META);
    hook.emit("keyup", META);

    expect(write).toHaveBeenCalledOnce();
  });

  it("on Windows, takes the copy's Insert as the hook reports it (0xEE52) for its own", () => {
    const platform = Object.getOwnPropertyDescriptor(process, "platform");

    Object.defineProperty(process, "platform", { value: "win32" });

    try {
      const { keys, write } = monitor("Shift");

      later(SHIFT);
      later(SHIFT);
      keys.copy();
      hook.emit("keydown", 29);
      hook.emit("keydown", 0xee_52);
      hook.emit("keyup", 0xee_52);
      hook.emit("keyup", 29);
      later(SHIFT);

      expect(write).toHaveBeenCalledOnce();
    } finally {
      if (platform !== undefined) {
        Object.defineProperty(process, "platform", platform);
      }
    }
  });

  it("does nothing once disarmed: the receipt went", () => {
    const { keys, write } = monitor("Shift");

    later(SHIFT);
    later(SHIFT);
    keys.disarmSecondKey();
    later(SHIFT);

    expect(write).not.toHaveBeenCalled();
  });

  it("without a second key, Shift ×4 is two captures, as always", () => {
    const { capture, write } = monitor(null);

    later(SHIFT);
    later(SHIFT);
    later(SHIFT);
    later(SHIFT);

    expect({
      captures: capture.mock.calls.length,
      writes: write.mock.calls.length,
    }).toStrictEqual({
      captures: 2,
      writes: 0,
    });
  });
});
