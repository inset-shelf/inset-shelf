import { once } from "node:events";
import { setImmediate as turn } from "node:timers/promises";
import { isDeepStrictEqual } from "node:util";

import { describe, expect, it } from "vite-plus/test";

import { rawFormat } from "./clipboard-privacy";
import {
  followSnips,
  inTurn,
  isScreenshotClipboard,
  isSnip,
  parseClipboardChange,
  readScreenshotPng,
  readSnipPng,
  sightSnip,
  SNIP_PAIR_MS,
  snipPicture,
  snipPixels,
} from "./screenshot-clipboard";
import type { SnipSeen, SnipShown, SnipSighting } from "./screenshot-clipboard";

describe(isScreenshotClipboard, () => {
  it("takes a clipboard holding only a screenshot's image", () => {
    expect(isScreenshotClipboard(["public.png"])).toBeTruthy();
    expect(isScreenshotClipboard(["public.png", "public.tiff"])).toBeTruthy();
  });

  it("leaves images copied from apps and anything with text", () => {
    expect(
      isScreenshotClipboard(["public.png", "public.html", "public.tiff"])
    ).toBeFalsy();
    expect(isScreenshotClipboard(["public.utf8-plain-text"])).toBeFalsy();
    expect(isScreenshotClipboard(["public.tiff"])).toBeFalsy();
  });
});

/**
 * The clipboard as Electron reads it, with its change counter: the list is taken at once, but the PNG is
 * fetched as the clipboard is when asked for. `onList` runs after the list is taken.
 */
const liveBoard = (onList: (swap: () => void) => void = () => {}) => {
  let count = 41;
  let replaced = false;

  // A password manager's private copy replaces the screenshot.
  const swap = (): void => {
    count += 1;
    replaced = true;
  };

  return {
    read: async () => {
      const types = replaced
        ? [rawFormat("org.nspasteboard.ConcealedType"), "image/png"]
        : ["image/png"];

      onList(swap);

      return await Promise.resolve([
        {
          getType: async (type: string) =>
            await Promise.resolve(
              new Blob([type === "image/png" && !replaced ? "shot" : "secret"])
            ),
          types,
        },
      ]);
    },
    sequence: async () => await Promise.resolve(count),
    swap,
  };
};

/** An image copied from an app: the picture with its HTML. */
const appCopy = async () =>
  await Promise.resolve([
    {
      getType: async () => await Promise.resolve(new Blob(["pic"])),
      types: ["text/html", "image/png"],
    },
  ]);

const fixedSequence = async () => await Promise.resolve(41);

describe(readScreenshotPng, () => {
  it("reads the PNG of the change the watcher saw", async () => {
    const board = liveBoard();
    const png = await readScreenshotPng(41, board.read, board.sequence);

    await expect(png?.text()).resolves.toBe("shot");
  });

  it("drops an image copied from an app when only a picture is wanted", async () => {
    await expect(
      readScreenshotPng(41, appCopy, fixedSequence, true)
    ).resolves.toBeNull();
    await expect(
      readScreenshotPng(41, appCopy, fixedSequence)
    ).resolves.not.toBeNull();
  });

  it("drops the image when the clipboard changed between the list and the PNG", async () => {
    const board = liveBoard((swap) => {
      swap();
    });

    await expect(
      readScreenshotPng(41, board.read, board.sequence)
    ).resolves.toBeNull();
  });

  it("drops the image when the clipboard changed after the watcher saw it", async () => {
    const board = liveBoard();

    board.swap();

    await expect(
      readScreenshotPng(41, board.read, board.sequence)
    ).resolves.toBeNull();
  });

  it("drops the image when the change counter can't be read", async () => {
    const board = liveBoard();

    await expect(
      readScreenshotPng(41, board.read, async () => await Promise.resolve(null))
    ).resolves.toBeNull();
    await expect(
      readScreenshotPng(
        41,
        board.read,
        async () => await Promise.reject(new Error("gone"))
      )
    ).resolves.toBeNull();
  });
});

/** A Windows DWORD, as a clipboard format holds it. */
const dword = (value: number): Blob =>
  new Blob([new Uint8Array([value, 0, 0, 0])]);

/** What a mark holds: its DWORD, or nothing Windows will hand over. */
type Mark = Blob | "unreadable";

/**
 * A Win+Shift+S snip as Electron lists it: the PNG, the OLE data object's
 * own formats, and the two marks that let clipboard history and the cloud
 * clipboard take it, each a DWORD. `more` are formats beside those.
 */
const snipBoard =
  (
    marks: { readonly history?: Mark; readonly cloud?: Mark } = {},
    more: readonly string[] = []
  ) =>
  async () => {
    const values = new Map<string, Mark>([
      ["image/png", new Blob(["snip"])],
      [rawFormat("DataObject"), new Blob(["ole"])],
      [rawFormat("Ole Private Data"), new Blob(["ole"])],
      [rawFormat("CanIncludeInClipboardHistory"), marks.history ?? dword(1)],
      [rawFormat("CanUploadToCloudClipboard"), marks.cloud ?? dword(1)],
      ...more.map((type) => [type, new Blob(["more"])] as const),
    ]);

    return await Promise.resolve([
      {
        getType: async (type: string) => {
          const value = values.get(type);

          if (!(value instanceof Blob)) {
            throw new TypeError("The format can’t be read.");
          }

          return await Promise.resolve(value);
        },
        types: [...values.keys()],
      },
    ]);
  };

describe(readSnipPng, () => {
  it("reads a snip that comes with what Windows adds to every one, when history and the cloud may take it", async () => {
    const png = await readSnipPng(41, snipBoard(), fixedSequence);

    await expect(png?.text()).resolves.toBe("snip");
  });

  it("drops a snip marked to stay out of clipboard history or off the cloud clipboard", async () => {
    await expect(
      readSnipPng(41, snipBoard({ history: dword(0) }), fixedSequence)
    ).resolves.toBeNull();
    await expect(
      readSnipPng(41, snipBoard({ cloud: dword(0) }), fixedSequence)
    ).resolves.toBeNull();
  });

  it("drops a snip whose mark can't be read", async () => {
    await expect(
      readSnipPng(41, snipBoard({ history: "unreadable" }), fixedSequence)
    ).resolves.toBeNull();
    await expect(
      readSnipPng(41, snipBoard({ cloud: "unreadable" }), fixedSequence)
    ).resolves.toBeNull();
  });

  it("drops a picture that comes with anything else, as an image copied from an app does", async () => {
    await expect(
      readSnipPng(41, snipBoard({}, ["text/html"]), fixedSequence)
    ).resolves.toBeNull();
    await expect(
      readSnipPng(41, snipBoard({}, ["text/plain"]), fixedSequence)
    ).resolves.toBeNull();
    await expect(
      readSnipPng(41, snipBoard({}, [rawFormat("FileName")]), fixedSequence)
    ).resolves.toBeNull();
  });

  it("drops the snip when the clipboard moved on, before the read or during it", async () => {
    let count = 41;

    await expect(
      readSnipPng(40, snipBoard(), fixedSequence)
    ).resolves.toBeNull();
    await expect(
      readSnipPng(
        41,
        async () => {
          count += 1;

          return await snipBoard()();
        },
        async () => await Promise.resolve(count)
      )
    ).resolves.toBeNull();
  });
});

const SNIPPING_TOOL = String.raw`C:\Program Files\WindowsApps\Microsoft.ScreenSketch_11.2609.15.0_x64__8wekyb3d8bbwe\SnippingTool\SnippingTool.exe`;
const BROWSER = String.raw`C:\Program Files\Google\Chrome\Application\chrome.exe`;
const INSET_SHELF = String.raw`C:\Users\user\AppData\Local\Programs\Inset Shelf\Inset Shelf.exe`;

describe(parseClipboardChange, () => {
  it("reads a line of the Windows helper: the change's number and the program that made it", () => {
    expect(
      parseClipboardChange(JSON.stringify({ owner: SNIPPING_TOOL, seq: 412 }))
    ).toStrictEqual({ owner: SNIPPING_TOOL, seq: 412 });
    expect(
      parseClipboardChange(JSON.stringify({ owner: null, seq: 413 }))
    ).toStrictEqual({ owner: null, seq: 413 });
  });

  it("leaves a line that is no change", () => {
    expect(parseClipboardChange("")).toBeNull();
    expect(parseClipboardChange("Add-Type : cannot compile")).toBeNull();
    expect(parseClipboardChange(JSON.stringify({ seq: 412 }))).toBeNull();
    expect(
      parseClipboardChange(JSON.stringify({ owner: 7, seq: 412 }))
    ).toBeNull();
    expect(parseClipboardChange(JSON.stringify(["public.png"]))).toBeNull();
  });
});

describe(isSnip, () => {
  it("takes a change Snipping Tool made", () => {
    expect(isSnip({ owner: SNIPPING_TOOL, seq: 412 })).toBeTruthy();
  });

  it("takes Snipping Tool in any casing, version and build of its package, wherever Windows keeps packages", () => {
    expect(
      isSnip({
        owner: String.raw`c:\program files\windowsapps\microsoft.screensketch_11.2609.15.0_x64__8WEKYB3D8BBWE\snippingtool\SNIPPINGTOOL.EXE`,
        seq: 1,
      })
    ).toBeTruthy();
    expect(
      isSnip({
        owner: String.raw`D:\WindowsApps\Microsoft.ScreenSketch_12.0.1.0_arm64__8wekyb3d8bbwe\SnippingTool\SnippingTool.exe`,
        seq: 2,
      })
    ).toBeTruthy();
  });

  it("leaves an image a browser copied", () => {
    expect(isSnip({ owner: BROWSER, seq: 414 })).toBeFalsy();
  });

  it("leaves a change no program owns, as the second one of a snip that is only copied", () => {
    expect(isSnip({ owner: null, seq: 413 })).toBeFalsy();
    expect(
      [
        { owner: SNIPPING_TOOL, seq: 412 },
        { owner: null, seq: 413 },
      ].filter(isSnip)
    ).toHaveLength(1);
  });

  it("leaves a SnippingTool.exe outside Snipping Tool's package", () => {
    for (const owner of [
      String.raw`C:\Windows\System32\SnippingTool.exe`,
      String.raw`C:\Users\user\Downloads\SnippingTool.exe`,
      String.raw`C:\Users\user\Microsoft.ScreenSketch\SnippingTool.exe`,
      String.raw`C:\Program Files\WindowsApps\Microsoft.ScreenSketch_11.2609.15.0_x64__abcdefgh12345\SnippingTool\SnippingTool.exe`,
      String.raw`C:\Program Files\WindowsApps\Other.ScreenSketch_11.2609.15.0_x64__8wekyb3d8bbwe\SnippingTool\SnippingTool.exe`,
    ]) {
      expect(isSnip({ owner, seq: 1 })).toBeFalsy();
    }
  });

  it("leaves another program in Snipping Tool's package", () => {
    expect(
      isSnip({
        owner: String.raw`C:\Program Files\WindowsApps\Microsoft.ScreenSketch_11.2609.15.0_x64__8wekyb3d8bbwe\SnippingTool\NotSnippingTool.exe`,
        seq: 1,
      })
    ).toBeFalsy();
  });
});

const line = (owner: string | null, seq: number): string =>
  JSON.stringify({ owner, seq });

/**
 * A clipboard whose image is read only once the test lets it be, as Electron
 * reads it after the helper's line. Given the change it holds then, it gives
 * the image only to a read of that change, as `readScreenshotPng` does.
 */
const slowClipboard = () => {
  const board = new EventTarget();
  let held: string | null = null;
  let at: number | null = null;

  return {
    finish: (image: string | null, change: number | null = null): void => {
      held = image;
      at = change;
      board.dispatchEvent(new Event("read"));
    },
    read: async (seq: number): Promise<string | null> => {
      await once(board, "read");

      return at === null || at === seq ? held : null;
    },
  };
};

/** A settle window that is over at once. */
const atOnce = async (): Promise<void> => {
  await Promise.resolve();
};

/** A promise the test lets through. */
const gate = <T>() => {
  const board = new EventTarget();
  let through: T | null = null;

  return {
    open: (value: T): void => {
      through = value;
      board.dispatchEvent(new Event("open"));
    },
    passed: (async (): Promise<T | null> => {
      await once(board, "open");

      return through;
    })(),
  };
};

/**
 * A snip, then an image a browser copies: what happens, and what must come
 * before what. The helper's lines come in the order of the changes; the
 * clipboard is read once the snip's line is in, and the settle window follows
 * the read.
 */
const COPY_STEPS = [
  "snip",
  "copy",
  "snip's line",
  "copy's line",
  "read",
  "settled",
] as const;

type CopyStep = (typeof COPY_STEPS)[number];

const COPY_STEPS_IN_ORDER: readonly (readonly [CopyStep, CopyStep])[] = [
  ["snip", "copy"],
  ["snip", "snip's line"],
  ["copy", "copy's line"],
  ["snip's line", "copy's line"],
  ["snip's line", "read"],
  ["read", "settled"],
];

const permutations = <T>(items: readonly T[]): readonly (readonly T[])[] =>
  items.length <= 1
    ? [items]
    : items.flatMap((item, index) =>
        permutations(items.toSpliced(index, 1)).map((rest) => [item, ...rest])
      );

const comesBefore = <T>(order: readonly T[], one: T, other: T): boolean =>
  order.indexOf(one) < order.indexOf(other);

/** Every order the steps can happen in. */
const copyOrders = (): readonly (readonly CopyStep[])[] =>
  permutations(COPY_STEPS).filter((order) =>
    COPY_STEPS_IN_ORDER.every(([one, other]) => comesBefore(order, one, other))
  );

/** What `followSnips` takes for the snip when the steps happen in this order. */
const playCopy = async (order: readonly CopyStep[]): Promise<string | null> => {
  let held = "nothing";
  let taken: Promise<string | null> = Promise.resolve(null);
  const read = gate<string>();
  const settled = gate<true>();

  const take = followSnips(
    async () => await read.passed,
    async () => {
      await settled.passed;
    }
  );

  const steps: Record<CopyStep, () => void> = {
    copy: () => {
      held = "the browser's image";
    },
    "copy's line": () => {
      void take(line(BROWSER, 414));
    },
    read: () => {
      read.open(held);
    },
    settled: () => {
      settled.open(true);
    },
    snip: () => {
      held = "the snip";
    },
    "snip's line": () => {
      taken = take(line(SNIPPING_TOOL, 412));
    },
  };

  for (const step of order) {
    steps[step]();
    // oxlint-disable-next-line no-await-in-loop -- each step happens once the one before is done with
    await turn();
  }

  return await taken;
};

describe(followSnips, () => {
  it("takes the image on the clipboard for a change Snipping Tool made", async () => {
    const take = followSnips(async () => await Promise.resolve("snip"), atOnce);

    await expect(take(line(SNIPPING_TOOL, 412))).resolves.toBe("snip");
  });

  it("leaves a change another program made, and a line that is no change, without reading the clipboard", async () => {
    let reads = 0;

    const take = followSnips(async () => {
      reads += 1;

      return await Promise.resolve("copied image");
    }, atOnce);

    await expect(take(line(BROWSER, 414))).resolves.toBeNull();
    await expect(take(line(null, 415))).resolves.toBeNull();
    await expect(take("Add-Type : cannot compile")).resolves.toBeNull();
    expect(reads).toBe(0);
  });

  it("leaves the image a browser copied after the snip, when the clipboard is only read then", async () => {
    const clipboard = slowClipboard();
    const take = followSnips(clipboard.read, atOnce);

    const snip = take(line(SNIPPING_TOOL, 412));
    const copy = take(line(BROWSER, 414));

    clipboard.finish("the browser's image");

    await expect(snip).resolves.toBeNull();
    await expect(copy).resolves.toBeNull();
  });

  it("takes the image at the snip's newest change though it changes the clipboard again, under no owner or its own, before it is read", async () => {
    const clipboard = slowClipboard();
    const take = followSnips(clipboard.read, atOnce);

    const first = take(line(SNIPPING_TOOL, 412));
    const unowned = take(line(null, 413));
    const again = take(line(SNIPPING_TOOL, 414));

    clipboard.finish("snip", 414);

    await expect(first).resolves.toBeNull();
    await expect(unowned).resolves.toBeNull();
    await expect(again).resolves.toBe("snip");
  });

  it("takes the snip at its second change under no owner, once the clipboard moved past its first before the read", async () => {
    const clipboard = slowClipboard();
    const take = followSnips(clipboard.read, atOnce);

    const first = take(line(SNIPPING_TOOL, 412));
    const unowned = take(line(null, 413));

    clipboard.finish("snip", 413);

    await expect(first).resolves.toBeNull();
    await expect(unowned).resolves.toBe("snip");
  });

  it("reads no change under no owner before any snip, or after another program's change that followed the snip", async () => {
    const read: number[] = [];

    const take = followSnips(async (seq) => {
      read.push(seq);

      return await Promise.resolve("copied image");
    }, atOnce);

    await take(line(null, 410));
    await take(line(SNIPPING_TOOL, 412));
    await take(line(BROWSER, 414));
    await expect(take(line(null, 415))).resolves.toBeNull();
    expect(read).toStrictEqual([412]);
  });

  it("takes a snip made after another program's change, as a copy from Inset Shelf is", async () => {
    const take = followSnips(async () => await Promise.resolve("snip"), atOnce);

    await expect(take(line(INSET_SHELF, 410))).resolves.toBeNull();
    await expect(take(line(SNIPPING_TOOL, 412))).resolves.toBe("snip");
  });

  it("leaves the image a browser copied after the snip, though the browser's line comes only after the read", async () => {
    await expect(
      playCopy([
        "snip",
        "copy",
        "snip's line",
        "read",
        "copy's line",
        "settled",
      ])
    ).resolves.toBeNull();
  });

  it("takes the snip when no other program's line comes within the settle window", async () => {
    await expect(
      playCopy([
        "snip",
        "snip's line",
        "read",
        "settled",
        "copy",
        "copy's line",
      ])
    ).resolves.toBe("the snip");
  });

  it("takes a snip then a browser's copy rightly in every order of the two, their lines, the read and the settle window, but for the three no line tells apart", async () => {
    const orders = copyOrders();

    const played = await Promise.all(
      orders.map(async (order) => ({
        order: order.join(", "),
        // The snip's image is the snip's only when it was read before the browser copied.
        right: comesBefore(order, "read", "copy") ? "the snip" : null,
        taken: await playCopy(order),
      }))
    );

    expect(orders).toHaveLength(9);
    expect(
      played
        .filter(({ right, taken }) => taken !== right)
        .map(({ order, taken }) => `${order}: ${taken ?? "nothing"}`)
    ).toStrictEqual([
      // The browser's line comes later than the settle window waits: its image reads as the snip.
      "snip, copy, snip's line, read, settled, copy's line: the browser's image",
      "snip, snip's line, copy, read, settled, copy's line: the browser's image",
      // The read held the snip, and the browser copied within the settle window: the snip is left, as it would be had the read come after the copy.
      "snip, snip's line, read, copy, copy's line, settled: nothing",
    ]);
  });
});

describe(inTurn, () => {
  it("hands results over in the order their work was started, whichever is done first", async () => {
    const handOver = inTurn();
    const handed: (string | null)[] = [];
    const slow = gate<string>();
    const fast = gate<string>();

    const first = handOver(slow.passed, (result) => {
      handed.push(result);
    });

    const second = handOver(fast.passed, (result) => {
      handed.push(result);
    });

    fast.open("the second file");
    await turn();

    expect(handed).toStrictEqual([]);

    slow.open("the first file");
    await Promise.all([first, second]);

    expect(handed).toStrictEqual(["the first file", "the second file"]);
  });

  it("hands the next result over though the one before it could not be taken", async () => {
    const handOver = inTurn();
    const handed: string[] = [];

    const first = handOver(Promise.resolve("the first file"), () => {
      throw new Error("no card");
    });

    const second = handOver(Promise.resolve("the second file"), (result) => {
      handed.push(result);
    });

    await expect(first).rejects.toThrow("no card");
    await second;

    expect(handed).toStrictEqual(["the second file"]);
  });
});

describe(snipPicture, () => {
  it("names two pictures alike only when they are the same size", () => {
    expect(snipPicture({ height: 600, width: 800 })).toBe(
      snipPicture({ height: 600, width: 800 })
    );
    expect(snipPicture({ height: 600, width: 800 })).not.toBe(
      snipPicture({ height: 800, width: 600 })
    );
    expect(snipPicture({ height: 11, width: 1 })).not.toBe(
      snipPicture({ height: 1, width: 11 })
    );
  });
});

describe(snipPixels, () => {
  it("names two clipboard images alike only when every pixel is the same", () => {
    expect(snipPixels(Uint8Array.of(10, 20, 30, 255))).toBe(
      snipPixels(Uint8Array.of(10, 20, 30, 255))
    );
    expect(snipPixels(Uint8Array.of(10, 20, 30, 255))).not.toBe(
      snipPixels(Uint8Array.of(10, 20, 31, 255))
    );
  });
});

const REGION = snipPicture({ height: 420, width: 760 });
const OTHER_REGION = snipPicture({ height: 300, width: 512 });

const copied = (
  at: number,
  picture = REGION,
  pixels = "one view"
): SnipSighting => ({
  at,
  from: "clipboard",
  picture,
  pixels,
});

const saved = (at: number, picture = REGION): SnipSighting => ({
  at,
  from: "file",
  picture,
});

/** What the card does for each sighting in turn. */
const sightAll = (
  sightings: readonly SnipSighting[]
): readonly SnipSeen<SnipSighting>[] => {
  let recent: readonly SnipShown<SnipSighting>[] = [];

  return sightings.map((next) => {
    const seen = sightSnip(recent, next);

    ({ recent } = seen);

    return seen;
  });
};

const cards = (sightings: readonly SnipSighting[]): readonly string[] =>
  sightAll(sightings).map((seen) => seen.card);

describe(sightSnip, () => {
  it("shows a card for a snip that only reaches the clipboard", () => {
    expect(cards([copied(0)])).toStrictEqual(["show"]);
  });

  it("shows a card for a screenshot that is only saved", () => {
    expect(cards([saved(0)])).toStrictEqual(["show"]);
  });

  it("shows one card for a snip saved, then copied twice, as measured with autosave on", () => {
    // File made at 18:54:38.210; the card shown at .225 and again at .464.
    expect(cards([saved(0), copied(15), copied(254)])).toStrictEqual([
      "show",
      "keep",
      "keep",
    ]);
  });

  it("shows one card for a snip copied, saved, then copied again, as measured with autosave on", () => {
    // The card shown at 18:55:29.898; file made at .951; the card shown again at 18:55:30.077.
    expect(cards([copied(0), saved(53), copied(179)])).toStrictEqual([
      "show",
      "name",
      "keep",
    ]);
  });

  it("shows one card for a snip copied twice, then saved", () => {
    expect(cards([copied(0), copied(179), saved(240)])).toStrictEqual([
      "show",
      "keep",
      "name",
    ]);
  });

  it("shows one card for a snip copied twice and never saved", () => {
    expect(cards([copied(0), copied(179)])).toStrictEqual(["show", "keep"]);
  });

  it("names the card after the file through the sighting that showed it", () => {
    const first = copied(0);
    const seen = sightAll([first, copied(179), saved(240)]);

    expect(seen[2]).toMatchObject({ card: "name", of: first });
  });

  it("pairs the sightings by when each was noticed, whichever was read first", () => {
    expect(cards([copied(800), saved(0), copied(980)])).toStrictEqual([
      "show",
      "name",
      "keep",
    ]);
  });

  it("shows a card each for two snips of different size a second apart", () => {
    expect(
      cards([
        copied(0),
        copied(180),
        copied(1000, OTHER_REGION),
        copied(1180, OTHER_REGION),
      ])
    ).toStrictEqual(["show", "keep", "show", "keep"]);
    expect(
      cards([
        saved(0),
        copied(15),
        copied(254),
        copied(1000, OTHER_REGION),
        saved(1053, OTHER_REGION),
        copied(1179, OTHER_REGION),
      ])
    ).toStrictEqual(["show", "keep", "keep", "show", "name", "keep"]);
  });

  it("shows a card each for two snips of the same size that show different things, 1.7 s apart", () => {
    expect(
      cards([copied(0, REGION, "one view"), copied(1700, REGION, "another")])
    ).toStrictEqual(["show", "show"]);
    expect(
      cards([
        copied(0, REGION, "one view"),
        copied(179, REGION, "one view"),
        copied(1700, REGION, "another"),
        copied(1879, REGION, "another"),
      ])
    ).toStrictEqual(["show", "keep", "show", "keep"]);
  });

  it("names each of two saved snips of the same size after its own file", () => {
    const first = copied(0, REGION, "one view");
    const second = copied(1700, REGION, "another");

    const seen = sightAll([
      first,
      saved(53),
      copied(179, REGION, "one view"),
      second,
      saved(1753),
      copied(1879, REGION, "another"),
    ]);

    expect(seen.map((each) => each.card)).toStrictEqual([
      "show",
      "name",
      "keep",
      "show",
      "name",
      "keep",
    ]);
    expect(seen[1]).toMatchObject({ of: first });
    expect(seen[4]).toMatchObject({ of: second });
  });

  it("names each of two snips of the same size after its own file, though the first file is read late", () => {
    const first = copied(0, REGION, "one view");
    const second = copied(1000, REGION, "another");
    const seen = sightAll([first, second, saved(53), saved(1053)]);

    expect(seen.map((each) => each.card)).toStrictEqual([
      "show",
      "show",
      "name",
      "name",
    ]);
    expect(seen[2]).toMatchObject({ of: first });
    expect(seen[3]).toMatchObject({ of: second });
  });

  it("shows a card each for two snips of the same size when the first one's file came before its copy", () => {
    const shown = cards([
      saved(0),
      copied(15, REGION, "one view"),
      copied(254, REGION, "one view"),
      copied(1700, REGION, "another"),
      saved(1753),
      copied(1879, REGION, "another"),
    ]).filter((card) => card === "show");

    expect(shown).toHaveLength(2);
  });

  it("names each of two quick snips after its own file, though the first file comes late", () => {
    const first = copied(0);
    const second = copied(1000, OTHER_REGION);

    const seen = sightAll([
      first,
      second,
      saved(1100),
      saved(1200, OTHER_REGION),
    ]);

    expect(seen.map((each) => each.card)).toStrictEqual([
      "show",
      "show",
      "name",
      "name",
    ]);
    expect(seen[2]).toMatchObject({ of: first });
    expect(seen[3]).toMatchObject({ of: second });
  });

  it("shows a card again for the same picture snipped after the window", () => {
    expect(
      cards([copied(0), copied(179), copied(SNIP_PAIR_MS + 1)])
    ).toStrictEqual(["show", "keep", "show"]);
    expect(
      cards([
        copied(0),
        saved(53),
        copied(179),
        copied(5000),
        saved(5053),
        copied(5179),
      ])
    ).toStrictEqual(["show", "name", "keep", "show", "name", "keep"]);
    expect(cards([saved(0), copied(SNIP_PAIR_MS + 1)])).toStrictEqual([
      "show",
      "show",
    ]);
    expect(cards([copied(0), saved(SNIP_PAIR_MS + 1)])).toStrictEqual([
      "show",
      "show",
    ]);
  });

  it("still joins a sighting at the window's edge", () => {
    expect(cards([copied(0), saved(SNIP_PAIR_MS)])).toStrictEqual([
      "show",
      "name",
    ]);
  });

  it("shows a card each for two saved screenshots of the same size, since a snip has one file", () => {
    expect(cards([saved(0), saved(400)])).toStrictEqual(["show", "show"]);
    expect(cards([copied(0), saved(53), saved(400)])).toStrictEqual([
      "show",
      "name",
      "show",
    ]);
  });
});

/** One sighting of a scenario: where it was noticed, the snip that made it, and when that snip made it. */
interface SnipEvent {
  readonly from: "clipboard" | "file";
  readonly snip: string;
  readonly made: number;
}

const copy = (snip: string, made: number): SnipEvent => ({
  from: "clipboard",
  made,
  snip,
});

const file = (snip: string, made: number): SnipEvent => ({
  from: "file",
  made,
  snip,
});

/** Every order two lines of events can be handed over in, each line keeping its own order. */
const interleavings = <T>(
  one: readonly T[],
  other: readonly T[]
): readonly (readonly T[])[] => {
  const [first, ...rest] = one;
  const [head, ...tail] = other;

  if (first === undefined) {
    return [other];
  }

  if (head === undefined) {
    return [one];
  }

  return [
    ...interleavings(rest, other).map((order) => [first, ...order]),
    ...interleavings(one, tail).map((order) => [head, ...order]),
  ];
};

type Clock = (event: SnipEvent, index: number) => number;

/** When a sighting was noticed: `sightSnip` is to pair by neither clock. */
const CLOCKS = {
  "noticed as it was handed over": (_event, index) => index * 100,
  "noticed as it was made, and handed over late": (event) => event.made,
} satisfies Record<string, Clock>;

/**
 * The cards on screen once the events are handed over in this order: each
 * card's picture and the file it is named after, both by the snip that made
 * them. Every snip is the same size, so only pixels and order tell two apart.
 */
const cardsOf = (
  order: readonly SnipEvent[],
  noticed: Clock
): readonly string[] => {
  let recent: readonly SnipShown<SnipSighting>[] = [];
  const shown: { of: SnipSighting; picture: string; name: string }[] = [];

  for (const [index, event] of order.entries()) {
    const at = noticed(event, index);

    const sighting =
      event.from === "clipboard" ? copied(at, REGION, event.snip) : saved(at);

    const seen = sightSnip(recent, sighting);

    ({ recent } = seen);

    if (seen.card === "show") {
      shown.push({
        name: event.from === "file" ? `${event.snip}'s file` : "no file",
        of: sighting,
        picture: event.snip,
      });
    }

    const named =
      seen.card === "name"
        ? shown.find((card) => card.of === seen.of)
        : undefined;

    if (named !== undefined) {
      named.name = `${event.snip}'s file`;
    }
  }

  return shown.map((card) => `${card.picture}, ${card.name}`).toSorted();
};

const tell = (order: readonly SnipEvent[]): string =>
  order.map((event) => `${event.snip} ${event.from}`).join(", ");

describe("a Windows snip's sightings, in every order", () => {
  // The watcher hands over the clipboard's changes in their order and the files in theirs (`inTurn`); a file comes before, between or after the changes.
  it.each([
    {
      onScreen: ["A, A's file"],
      copies: [copy("A", 0)],
      files: [file("A", 53)],
      orders: 2,
      scenario: "one snip, copied and saved",
    },
    {
      onScreen: ["A, A's file"],
      copies: [copy("A", 0), copy("A", 179)],
      files: [file("A", 53)],
      orders: 3,
      scenario: "one snip, copied twice and saved",
    },
    {
      onScreen: ["A, A's file", "B, B's file"],
      copies: [copy("A", 0), copy("B", 1000)],
      files: [file("A", 53), file("B", 1053)],
      orders: 6,
      scenario: "two snips of the same size, each copied and saved",
    },
    {
      onScreen: ["A, A's file", "B, B's file"],
      copies: [copy("A", 0), copy("A", 179), copy("B", 1000), copy("B", 1179)],
      files: [file("A", 53), file("B", 1053)],
      orders: 15,
      scenario: "two snips of the same size, each copied twice and saved",
    },
    {
      onScreen: ["A, A's file", "B, no file"],
      copies: [copy("A", 15), copy("A", 254), copy("B", 1700)],
      files: [file("A", 0)],
      orders: 4,
      scenario:
        "a snip whose file comes first, then one of the same size that is only copied",
    },
  ])(
    "shows one card per snip, named after its own file: $scenario",
    ({ copies, files, onScreen, orders }) => {
      const all = interleavings(copies, files);

      const wrong = all.flatMap((order) =>
        Object.entries(CLOCKS)
          .map(([clock, noticed]) => ({
            cards: cardsOf(order, noticed),
            clock,
            order: tell(order),
          }))
          .filter((played) => !isDeepStrictEqual(played.cards, onScreen))
      );

      expect(all).toHaveLength(orders);
      expect(wrong).toStrictEqual([]);
    }
  );

  it("can't tell whose file it is when one of two snips of the same size is not saved: the older takes it", () => {
    const [onlyTheSecondSaved] = interleavings(
      [copy("A", 0), copy("B", 1000)],
      [file("B", 1053)]
    ).map((order) => cardsOf(order, CLOCKS["noticed as it was handed over"]));

    expect(onlyTheSecondSaved).toStrictEqual(["A, B's file", "B, no file"]);
  });

  it("can't tell whose file it is when the second snip's file is handed over first: the two swap names", () => {
    expect(
      cardsOf(
        [copy("A", 0), copy("B", 1000), file("B", 1053), file("A", 53)],
        CLOCKS["noticed as it was made, and handed over late"]
      )
    ).toStrictEqual(["A, B's file", "B, A's file"]);
  });

  it("can't tell a snip from the screenshot of its size that was only saved just before: the snip has no card", () => {
    // Win+PrtScn saves a file and Snipping Tool copies another picture: the file says nothing of its pixels.
    expect(
      cards([saved(0), copied(1000, REGION, "another view")])
    ).toStrictEqual(["show", "keep"]);
  });
});
