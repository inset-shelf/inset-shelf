import { describe, expect, it } from "vite-plus/test";

import { rawFormat } from "./clipboard-privacy";
import {
  isScreenshotClipboard,
  readScreenshotPng,
} from "./screenshot-clipboard";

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
