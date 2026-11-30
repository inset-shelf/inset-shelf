import { describe, expect, it } from "vite-plus/test";

import {
  isScreenshotClipboard,
  isSnip,
  parseClipboardChange,
  sightSnip,
  SNIP_PAIR_MS,
} from "./screenshot-clipboard";
import type { SnipCard, SnipSighting } from "./screenshot-clipboard";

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

  it("leaves a change no program owns, as the second one of every snip", () => {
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

/** What the card does for each sighting in turn. */
const cards = (sightings: readonly SnipSighting[]): readonly SnipCard[] => {
  let waiting: SnipSighting | null = null;

  return sightings.map((next) => {
    const seen = sightSnip(waiting, next);

    ({ waiting } = seen);

    return seen.card;
  });
};

describe(sightSnip, () => {
  it("shows a card for a snip that only reaches the clipboard", () => {
    expect(cards([{ at: 0, from: "clipboard" }])).toStrictEqual(["show"]);
  });

  it("shows one card for a snip saved after it was copied, and names it after the file", () => {
    expect(
      cards([
        { at: 0, from: "clipboard" },
        { at: 800, from: "file" },
      ])
    ).toStrictEqual(["show", "name"]);
  });

  it("shows one card for a snip copied after it was saved, and keeps the file's name", () => {
    expect(
      cards([
        { at: 0, from: "file" },
        { at: 800, from: "clipboard" },
      ])
    ).toStrictEqual(["show", "keep"]);
  });

  it("pairs the two by when each was noticed, whichever was read first", () => {
    expect(
      cards([
        { at: 800, from: "clipboard" },
        { at: 0, from: "file" },
      ])
    ).toStrictEqual(["show", "name"]);
  });

  it("shows a card each for a snip and a screenshot saved later", () => {
    expect(
      cards([
        { at: 0, from: "clipboard" },
        { at: SNIP_PAIR_MS + 1, from: "file" },
      ])
    ).toStrictEqual(["show", "show"]);
    expect(
      cards([
        { at: 0, from: "file" },
        { at: SNIP_PAIR_MS + 1, from: "clipboard" },
      ])
    ).toStrictEqual(["show", "show"]);
  });

  it("shows a card each for two screenshots from the same place", () => {
    expect(
      cards([
        { at: 0, from: "file" },
        { at: 400, from: "file" },
      ])
    ).toStrictEqual(["show", "show"]);
    expect(
      cards([
        { at: 0, from: "clipboard" },
        { at: 400, from: "clipboard" },
      ])
    ).toStrictEqual(["show", "show"]);
  });

  it("pairs a sighting once, so the next snip shows its own card", () => {
    expect(
      cards([
        { at: 0, from: "clipboard" },
        { at: 500, from: "file" },
        { at: 1500, from: "clipboard" },
        { at: 2000, from: "file" },
      ])
    ).toStrictEqual(["show", "name", "show", "name"]);
    expect(
      cards([
        { at: 0, from: "file" },
        { at: 500, from: "clipboard" },
        { at: 1500, from: "file" },
        { at: 2000, from: "clipboard" },
      ])
    ).toStrictEqual(["show", "keep", "show", "keep"]);
  });
});
