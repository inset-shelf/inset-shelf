import { describe, expect, it, vi } from "vite-plus/test";

import { rawFormat } from "./clipboard-privacy";
import {
  createScreenshotTaker,
  keepUndoubted,
  readTakenSnip,
} from "./take-screenshot";
import type { ScreenshotTakerSeams } from "./take-screenshot";

const PNG = new Uint8Array([137, 80, 78, 71]);

const SNIPPING_TOOL = String.raw`C:\Program Files\WindowsApps\Microsoft.ScreenSketch_11.2609.15.0_x64__8wekyb3d8bbwe\SnippingTool\SnippingTool.exe`;
const BROWSER = String.raw`C:\Program Files\Google\Chrome\Application\chrome.exe`;
const NOTEPAD = String.raw`C:\Windows\System32\notepad.exe`;

const missing = (): never => {
  throw new Error("ENOENT");
};

const seams = (
  overrides: Partial<ScreenshotTakerSeams> = {}
): ScreenshotTakerSeams => ({
  clipboard: {
    changes: () => ({ changes: [], seq: 1 }),
    readPng: () => null,
  },
  openExternal: vi.fn<(url: string) => void>(),
  platform: "darwin",
  readFile: vi.fn<(file: string) => Uint8Array>(() => PNG),
  removeFile: vi.fn<(file: string) => void>(),
  run: vi.fn<
    (
      command: string,
      args: readonly string[]
    ) => { code: number | null; stderr: string }
  >(() => ({ code: 0, stderr: "" })),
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

const takeResult = async (s: ScreenshotTakerSeams) =>
  await createScreenshotTaker(s).take();

const take = async (s: ScreenshotTakerSeams) => {
  const { png } = await takeResult(s);

  return png;
};

/** One change of the Windows clipboard: when it came, in ms after the snip opened (before it when negative), its count, and the program Windows names for it, or null. */
type Change = readonly [at: number, seq: number, owner: string | null];

interface Listener {
  /** Whether the helper's listener started. */
  readonly listening?: boolean;
  /** How long after a change the listener has it recorded. */
  readonly lag?: number;
}

/**
 * A Windows clipboard that `changes` change as the clock passes them, at
 * count 5 before the first; `pictures` are the counts that hold a picture
 * read as a snip's.
 */
const windowsClipboard = (
  changes: readonly Change[],
  pictures: readonly number[],
  { lag = 0, listening = true }: Listener = {}
): ScreenshotTakerSeams => {
  const { now, wait } = clock();

  return seams({
    clipboard: {
      // What a look at the clipboard alone tells: its count, and the owner then.
      change: () => {
        const newest = changes.findLast(([at]) => at <= now());

        return { owner: newest?.[2] ?? null, seq: newest?.[1] ?? 5 };
      },
      changes: () => ({
        changes: listening
          ? changes
              .filter(([at]) => at + lag <= now())
              .map(([at, seq, owner]) => ({ at, owner, seq }))
          : null,
        seq: changes.findLast(([at]) => at <= now())?.[1] ?? 5,
      }),
      readPng: (at) => (pictures.includes(at) ? PNG : null),
    },
    now,
    platform: "win32",
    wait,
  });
};

/** The box that asks about a doubted picture, answered with `answer`. */
const ask = (answer: boolean) =>
  vi.fn<(png: Uint8Array) => Promise<boolean>>(
    async () => await Promise.resolve(answer)
  );

describe(createScreenshotTaker, () => {
  it("returns the PNG the macOS selection tool wrote", async () => {
    const s = seams();

    await expect(take(s)).resolves.toStrictEqual(PNG);
    expect(s.run).toHaveBeenCalledWith("/usr/sbin/screencapture", [
      "-i",
      "-x",
      "/tmp/inset-shot-abc.png",
    ]);
  });

  it("is null when the selection is cancelled", async () => {
    await expect(
      take(seams({ run: () => ({ code: 1, stderr: "" }) }))
    ).resolves.toBeNull();
  });

  it("says why when the selection tool fails", async () => {
    const stderr = "could not create image from display\n";

    await expect(
      takeResult(seams({ run: () => ({ code: 1, stderr }) }))
    ).resolves.toStrictEqual({
      doubted: false,
      png: null,
      problem: "could not create image from display",
    });
  });

  it("says nothing for a cancel, which exits without a word", async () => {
    await expect(
      takeResult(seams({ run: () => ({ code: 1, stderr: "" }) }))
    ).resolves.toStrictEqual({ doubted: false, png: null, problem: "" });
  });

  it("says so when the selection tool cannot start", async () => {
    const { png, problem } = await takeResult(
      seams({ run: () => ({ code: null, stderr: "" }) })
    );

    expect(png).toBeNull();
    expect(problem).toContain("could not start");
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
      seams({ run: () => ({ code: 1, stderr: "" }) }),
      seams({ readFile: missing }),
    ];

    await Promise.all(all.map(take));

    for (const s of all) {
      expect(s.removeFile).toHaveBeenCalledWith("/tmp/inset-shot-abc.png");
    }
  });

  it("reads the clipboard image the Windows snip leaves", async () => {
    const s = windowsClipboard([[500, 6, SNIPPING_TOOL]], [6]);

    await expect(take(s)).resolves.toStrictEqual(PNG);
    expect(s.openExternal).toHaveBeenCalledWith("ms-screenclip:");
  });

  it("opens no snip on Windows when the clipboard counter can't be read", async () => {
    const s = seams({
      clipboard: { changes: () => null, readPng: () => PNG },
      platform: "win32",
    });

    await expect(take(s)).resolves.toBeNull();
    expect(s.openExternal).not.toHaveBeenCalled();
  });

  it("gives up on Windows after 30 seconds", async () => {
    const s = windowsClipboard([[-300, 5, SNIPPING_TOOL]], [5]);

    await expect(take(s)).resolves.toBeNull();
    expect(s.now?.()).toBeGreaterThanOrEqual(30_000);
    expect(s.now?.()).toBeLessThan(31_000);
  });

  it("keeps waiting when the clipboard changes to something that is no image", async () => {
    await expect(
      take(
        windowsClipboard(
          [
            [500, 6, NOTEPAD],
            [1000, 7, SNIPPING_TOOL],
          ],
          [7]
        )
      )
    ).resolves.toStrictEqual(PNG);
  });

  it("doubts no picture Snipping Tool put on the clipboard, so a normal snip asks nothing", async () => {
    await expect(
      takeResult(windowsClipboard([[700, 6, SNIPPING_TOOL]], [6]))
    ).resolves.toStrictEqual({ doubted: false, png: PNG, problem: "" });
  });

  it("doubts a picture another program copies once the snip is cancelled, though it is the clipboard's only change", async () => {
    await expect(
      takeResult(windowsClipboard([[700, 6, BROWSER]], [6]))
    ).resolves.toStrictEqual({ doubted: true, png: PNG, problem: "" });
  });

  it("doubts a picture copied under no program's name after a change Snipping Tool made before the snip opened", async () => {
    await expect(
      takeResult(
        windowsClipboard(
          [
            [-300, 5, SNIPPING_TOOL],
            [300, 6, null],
          ],
          [6]
        )
      )
    ).resolves.toStrictEqual({ doubted: true, png: PNG, problem: "" });
  });

  it("doubts no snip read at its own second change, which Windows names no program for", async () => {
    await expect(
      takeResult(
        windowsClipboard(
          [
            [300, 6, SNIPPING_TOOL],
            [1000, 7, null],
          ],
          [7]
        )
      )
    ).resolves.toStrictEqual({ doubted: false, png: PNG, problem: "" });
  });

  it("doubts no snip whose two changes both come between two looks at the clipboard", async () => {
    await expect(
      takeResult(
        windowsClipboard(
          [
            [300, 6, SNIPPING_TOOL],
            [480, 7, null],
          ],
          [7]
        )
      )
    ).resolves.toStrictEqual({ doubted: false, png: PNG, problem: "" });
  });

  it("doubts a picture copied under no program's name seconds after a change of Snipping Tool's that gave none", async () => {
    await expect(
      takeResult(
        windowsClipboard(
          [
            [300, 6, SNIPPING_TOOL],
            [5000, 7, null],
          ],
          [7]
        )
      )
    ).resolves.toStrictEqual({ doubted: true, png: PNG, problem: "" });
  });

  it("doubts a picture copied under no program's name when another program's change came between it and Snipping Tool's", async () => {
    await expect(
      takeResult(
        windowsClipboard(
          [
            [300, 6, SNIPPING_TOOL],
            [400, 7, NOTEPAD],
            [700, 8, null],
          ],
          [8]
        )
      )
    ).resolves.toStrictEqual({ doubted: true, png: PNG, problem: "" });
  });

  it("doubts no snip taken after another copy stayed on the clipboard: Snipping Tool made it", async () => {
    await expect(
      takeResult(
        windowsClipboard(
          [
            [100, 6, NOTEPAD],
            [800, 7, SNIPPING_TOOL],
          ],
          [7]
        )
      )
    ).resolves.toStrictEqual({ doubted: false, png: PNG, problem: "" });
  });

  it("doubts a picture another program copies after a change of Snipping Tool's that gave none", async () => {
    await expect(
      takeResult(
        windowsClipboard(
          [
            [300, 6, SNIPPING_TOOL],
            [600, 7, BROWSER],
          ],
          [7]
        )
      )
    ).resolves.toStrictEqual({ doubted: true, png: PNG, problem: "" });
  });

  it("doubts no snip looked at before the listener has its change recorded: the next look has it", async () => {
    await expect(
      takeResult(windowsClipboard([[490, 6, SNIPPING_TOOL]], [6], { lag: 20 }))
    ).resolves.toStrictEqual({ doubted: false, png: PNG, problem: "" });
  });

  it("doubts a picture whose change the listener never records, and still hands it over", async () => {
    await expect(
      takeResult(
        windowsClipboard([[700, 6, SNIPPING_TOOL]], [6], {
          lag: Number.POSITIVE_INFINITY,
        })
      )
    ).resolves.toStrictEqual({ doubted: true, png: PNG, problem: "" });
  });

  it("doubts every picture when the listener could not start, Snipping Tool's too", async () => {
    await expect(
      takeResult(
        windowsClipboard([[700, 6, SNIPPING_TOOL]], [6], { listening: false })
      )
    ).resolves.toStrictEqual({ doubted: true, png: PNG, problem: "" });
  });

  it("doubts no screenshot on macOS, which hands it over in a file of its own", async () => {
    await expect(takeResult(seams())).resolves.toStrictEqual({
      doubted: false,
      png: PNG,
      problem: "",
    });
  });

  it("is null on other platforms", async () => {
    const s = seams({ platform: "linux" });

    await expect(take(s)).resolves.toBeNull();
    expect(s.run).not.toHaveBeenCalled();
  });
});

describe(keepUndoubted, () => {
  it("asks nothing about a screenshot that is not doubted, and keeps it", async () => {
    const asked = ask(false);
    const taken = { doubted: false, png: PNG, problem: "" };

    await expect(keepUndoubted(taken, asked)).resolves.toBe(taken);
    expect(asked).not.toHaveBeenCalled();
  });

  it("asks nothing about a cancel or a failure", async () => {
    const asked = ask(false);
    const failed = { doubted: false, png: null, problem: "No display." };

    await expect(keepUndoubted(failed, asked)).resolves.toBe(failed);
    expect(asked).not.toHaveBeenCalled();
  });

  it("shows a doubted picture and keeps it when the user says it is the snip", async () => {
    const asked = ask(true);
    const taken = { doubted: true, png: PNG, problem: "" };

    await expect(keepUndoubted(taken, asked)).resolves.toBe(taken);
    expect(asked).toHaveBeenCalledExactlyOnceWith(PNG);
  });

  it("drops a doubted picture the user says is not the snip, as a cancel", async () => {
    await expect(
      keepUndoubted({ doubted: true, png: PNG, problem: "" }, ask(false))
    ).resolves.toStrictEqual({ doubted: false, png: null, problem: "" });
  });
});

/** A Windows DWORD of 1, as a clipboard format holds it: clipboard history and the cloud clipboard may take the copy. */
const allowed = (): Blob => new Blob([new Uint8Array([1, 0, 0, 0])]);

/** The clipboard after a snip, as Electron lists it: the PNG beside what Windows adds to every snip, and `more` formats beside those. */
const snipBoard =
  (more: readonly string[] = []) =>
  async () => {
    const values = new Map<string, Blob>([
      ["image/png", new Blob([PNG])],
      [rawFormat("DataObject"), new Blob(["ole"])],
      [rawFormat("Ole Private Data"), new Blob(["ole"])],
      [rawFormat("CanIncludeInClipboardHistory"), allowed()],
      [rawFormat("CanUploadToCloudClipboard"), allowed()],
      ...more.map((type) => [type, new Blob(["more"])] as const),
    ]);

    return await Promise.resolve([
      {
        getType: async (type: string) =>
          await Promise.resolve(values.get(type) ?? new Blob([])),
        types: [...values.keys()],
      },
    ]);
  };

const atChange = async () => await Promise.resolve(6);

describe(readTakenSnip, () => {
  it("reads the snip Quick Capture asked for, with the formats Windows adds to every snip beside it", async () => {
    await expect(
      readTakenSnip(6, snipBoard(), atChange)
    ).resolves.toStrictEqual(PNG);
  });

  it("leaves a picture that comes with anything else, as an image copied from an app does, and a clipboard that moved on", async () => {
    await expect(
      readTakenSnip(6, snipBoard(["text/html"]), atChange)
    ).resolves.toBeNull();
    await expect(readTakenSnip(5, snipBoard(), atChange)).resolves.toBeNull();
  });
});
