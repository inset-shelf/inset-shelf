import { describe, expect, it } from "vite-plus/test";

import {
  isScreenshotClipboard,
  isSnip,
  parseClipboardChange,
  sightSnip,
  SNIP_PAIR_MS,
  snipPicture,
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

const SNIPPING_TOOL = String.raw`C:\Program Files\WindowsApps\Microsoft.ScreenSketch_11.2609.15.0_x64__8wekyb3d8bbwe\SnippingTool\SnippingTool.exe`;
const BROWSER = String.raw`C:\Program Files\Google\Chrome\Application\chrome.exe`;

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

const REGION = snipPicture({ height: 420, width: 760 });
const OTHER_REGION = snipPicture({ height: 300, width: 512 });

const copied = (at: number, picture = REGION): SnipSighting => ({
  at,
  from: "clipboard",
  picture,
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

    expect(seen[2]).toStrictEqual({
      card: "name",
      of: first,
      recent: [{ saved: true, shown: first }],
    });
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
