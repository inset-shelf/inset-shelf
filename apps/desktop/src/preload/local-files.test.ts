import { describe, expect, it } from "vite-plus/test";

import { sendLocal } from "./local-files";

interface Dropped {
  readonly name: string;
  /** "" for a file with no path on disk, as webUtils.getPathForFile answers. */
  readonly path: string;
}

const SHARE = String.raw`\\nas\team\Plan.png`;

/** Hands `files` over as the shelf's preload does, and keeps what main was asked. */
const hand = async (files: readonly Dropped[]) => {
  const asked: (readonly string[])[] = [];

  const result = await sendLocal({
    files,
    pathOf: (file) => file.path,
    send: async (paths) => {
      asked.push(paths);

      return await Promise.resolve({ count: paths.length, ok: true });
    },
    unsent: { count: 0, ok: false },
  });

  return { asked, result };
};

describe(sendLocal, () => {
  it("never asks main about a file on a network share, and names it", async () => {
    const { asked, result } = await hand([{ name: "Plan.png", path: SHARE }]);

    expect(asked).toStrictEqual([]);

    expect(result).toStrictEqual({
      count: 0,
      ok: false,
      refused: ["Plan.png"],
    });
  });

  it("answers null only when no file has a path on disk", async () => {
    const { asked, result } = await hand([
      { name: "Copied.png", path: "" },
      { name: "Other.png", path: "" },
    ]);

    expect(asked).toStrictEqual([]);
    expect(result).toBeNull();
  });

  it("sends the local files in order, and names the refused beside main's answer", async () => {
    const { asked, result } = await hand([
      { name: "Notes.txt", path: "/Users/anna/Desktop/Notes.txt" },
      { name: "Quote.pdf", path: "//nas/team/Quote.pdf" },
      { name: "Plan.png", path: String.raw`C:\Users\anna\Plan.png` },
    ]);

    expect(asked).toStrictEqual([
      ["/Users/anna/Desktop/Notes.txt", String.raw`C:\Users\anna\Plan.png`],
    ]);

    expect(result).toStrictEqual({
      count: 2,
      ok: true,
      refused: ["Quote.pdf"],
    });
  });

  it("names a refused file beside one with no path, which is not then read as bytes", async () => {
    const { result } = await hand([
      { name: "Plan.png", path: SHARE },
      { name: "Copied.png", path: "" },
    ]);

    expect(result).toStrictEqual({
      count: 0,
      ok: false,
      refused: ["Plan.png"],
    });
  });

  it("looks at the first 50 files", async () => {
    const { asked } = await hand(
      Array.from({ length: 60 }, (_, index) => ({
        name: `${index}.txt`,
        path: `/Users/anna/Desktop/${index}.txt`,
      }))
    );

    expect(asked.map((paths) => paths.length)).toStrictEqual([50]);
  });
});
