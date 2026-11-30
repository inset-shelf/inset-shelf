import { describe, expect, it, vi } from "vite-plus/test";

import { createScreenshotTaker } from "./take-screenshot";
import type { ScreenshotTakerSeams } from "./take-screenshot";

const PNG = new Uint8Array([137, 80, 78, 71]);

const missing = (): never => {
  throw new Error("ENOENT");
};

const seams = (
  overrides: Partial<ScreenshotTakerSeams> = {}
): ScreenshotTakerSeams => ({
  clipboard: {
    readPng: () => null,
    sequence: () => 1,
  },
  openExternal: vi.fn<(url: string) => void>(),
  platform: "darwin",
  readFile: vi.fn<(file: string) => Uint8Array>(() => PNG),
  removeFile: vi.fn<(file: string) => void>(),
  run: vi.fn<(command: string, args: readonly string[]) => number>(() => 0),
  tempPath: () => "/tmp/inset-shot-abc.png",
  wait: vi.fn<(ms: number) => void>(),
  ...overrides,
});

/** A clock that moves 250 ms per wait, so the poll's 30 s limit is reached without sleeping. */
const clock = () => {
  let now = 0;

  return {
    now: () => now,
    wait: () => {
      now += 250;
    },
  };
};

const take = async (s: ScreenshotTakerSeams) =>
  await createScreenshotTaker(s).take();

describe(createScreenshotTaker, () => {
  it("returns the PNG the macOS selection tool wrote", async () => {
    const s = seams();

    await expect(take(s)).resolves.toStrictEqual(PNG);
    expect(s.run).toHaveBeenCalledWith("/usr/bin/screencapture", [
      "-i",
      "-x",
      "/tmp/inset-shot-abc.png",
    ]);
  });

  it("is null when the selection is cancelled", async () => {
    await expect(take(seams({ run: () => 1 }))).resolves.toBeNull();
  });

  it("is null when no file was written", async () => {
    await expect(take(seams({ readFile: missing }))).resolves.toBeNull();
  });

  it("is null for an empty file", async () => {
    await expect(
      take(seams({ readFile: () => new Uint8Array() }))
    ).resolves.toBeNull();
  });

  it("always removes the temp file", async () => {
    const all = [
      seams(),
      seams({ run: () => 1 }),
      seams({ readFile: missing }),
    ];

    await Promise.all(all.map(take));

    for (const s of all) {
      expect(s.removeFile).toHaveBeenCalledWith("/tmp/inset-shot-abc.png");
    }
  });

  it("reads the clipboard image the Windows snip leaves", async () => {
    let sequence = 5;
    let polls = 0;

    const s = seams({
      clipboard: {
        readPng: () => PNG,
        sequence: () => {
          polls += 1;

          if (polls === 3) {
            sequence = 6;
          }

          return sequence;
        },
      },
      platform: "win32",
    });

    await expect(take(s)).resolves.toStrictEqual(PNG);
    expect(s.openExternal).toHaveBeenCalledWith("ms-screenclip:");
  });

  it("opens no snip on Windows when the clipboard counter can't be read", async () => {
    const s = seams({
      clipboard: { readPng: () => PNG, sequence: () => null },
      platform: "win32",
    });

    await expect(take(s)).resolves.toBeNull();
    expect(s.openExternal).not.toHaveBeenCalled();
  });

  it("gives up on Windows after 30 seconds", async () => {
    const { now, wait } = clock();

    const s = seams({
      clipboard: { readPng: () => PNG, sequence: () => 5 },
      now,
      platform: "win32",
      wait,
    });

    await expect(take(s)).resolves.toBeNull();
    expect(now()).toBeGreaterThanOrEqual(30_000);
    expect(now()).toBeLessThan(31_000);
  });

  it("keeps waiting when the clipboard changes to something that is no image", async () => {
    let sequence = 5;
    let polls = 0;
    const { now, wait } = clock();

    const s = seams({
      clipboard: {
        // The first change carries text; the second, the snip.
        readPng: () => (sequence === 7 ? PNG : null),
        sequence: () => {
          polls += 1;

          if (polls >= 6) {
            sequence = 7;
          } else if (polls >= 3) {
            sequence = 6;
          }

          return sequence;
        },
      },
      now,
      platform: "win32",
      wait,
    });

    await expect(take(s)).resolves.toStrictEqual(PNG);
  });

  it("is null on other platforms", async () => {
    const s = seams({ platform: "linux" });

    await expect(take(s)).resolves.toBeNull();
    expect(s.run).not.toHaveBeenCalled();
  });
});
