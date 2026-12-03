import path from "node:path";

import { isLocalAbsolutePath } from "@shared/local-path";
import { describe, expect, it } from "vite-plus/test";

import { copiedFilePaths } from "./copied-files";

const item = (data: Record<string, string>) => ({
  getType: async (type: string) =>
    await Promise.resolve(new Blob([data[type] ?? ""])),
  types: Object.keys(data),
});

const isWindows = process.platform === "win32";

describe(copiedFilePaths, () => {
  it.runIf(isWindows)(
    "reads every file Explorer copied, in order, from the URI list",
    async () => {
      await expect(
        copiedFilePaths([
          item({
            "text/uri-list":
              "file:///C:/Users/me/chart%20sample.png\r\nfile:///C:/Users/me/notes.txt",
          }),
        ])
      ).resolves.toStrictEqual([
        String.raw`C:\Users\me\chart sample.png`,
        String.raw`C:\Users\me\notes.txt`,
      ]);
    }
  );

  it.skipIf(isWindows)(
    "reads each file Finder copied, one per pasteboard item",
    async () => {
      const fileUrl =
        'electron application/osclipboard;format="public.file-url"';

      await expect(
        copiedFilePaths([
          item({
            [fileUrl]: "file:///Users/me/chart%20sample.png",
            "text/plain": "chart sample.png",
          }),
          item({ [fileUrl]: "file:///Users/me/notes.txt" }),
        ])
      ).resolves.toStrictEqual([
        "/Users/me/chart sample.png",
        "/Users/me/notes.txt",
      ]);
    }
  );

  it("skips the URI list's comments, its web addresses and repeats", async () => {
    const file = isWindows ? "file:///C:/a.txt" : "file:///a.txt";

    await expect(
      copiedFilePaths([
        item({
          "text/uri-list": `# copied\r\n${file}\r\nhttps://example.com/\r\n${file}\r\n`,
        }),
      ])
    ).resolves.toStrictEqual([isWindows ? String.raw`C:\a.txt` : "/a.txt"]);
  });

  it.each([
    [
      "a file reached as \\\\localhost, as its address is written",
      "file://localhost/c$/Users/me/share%20file.txt",
      String.raw`\\localhost\c$\Users\me\share file.txt`,
    ],
    [
      "a file reached as \\\\localhost, as its address is read once the host that names this computer is dropped",
      "file:///c$/Users/me/share%20file.txt",
      String.raw`\\localhost\c$\Users\me\share file.txt`,
    ],
    [
      "a file reached as \\\\LOCALHOST",
      "file://LOCALHOST/c$/Users/me/share%20file.txt",
      String.raw`\\localhost\c$\Users\me\share file.txt`,
    ],
    [
      "a file reached by an address of numbers",
      "file://127.0.0.1/c$/Users/me/share%20file.txt",
      String.raw`\\127.0.0.1\c$\Users\me\share file.txt`,
    ],
    [
      "a file on another computer's share",
      "file://server/share/share%20file.txt",
      String.raw`\\server\share\share file.txt`,
    ],
  ])(
    "reads %s on Windows as its share's path, which is no file on this computer, with its name whole",
    async (_, url, share) => {
      const paths = await copiedFilePaths(
        [item({ "text/uri-list": url })],
        true
      );

      expect({
        local: paths.map(isLocalAbsolutePath),
        names: paths.map((file) => path.win32.basename(file)),
        paths,
      }).toStrictEqual({
        local: [false],
        names: ["share file.txt"],
        paths: [share],
      });
    }
  );

  it("reads a file on this computer's drive on Windows as that file, though its address names this computer", async () => {
    await expect(
      copiedFilePaths(
        [item({ "text/uri-list": "file://localhost/C:/Users/me/notes.txt" })],
        true
      )
    ).resolves.toStrictEqual([String.raw`C:\Users\me\notes.txt`]);
  });

  it("keeps a file reached as \\\\localhost beside a file on this computer, in order, so the shelf names the one it refuses", async () => {
    await expect(
      copiedFilePaths(
        [
          item({
            "text/uri-list":
              "file:///C:/Users/me/notes.txt\r\nfile://localhost/c$/Users/me/share%20file.txt",
          }),
        ],
        true
      )
    ).resolves.toStrictEqual([
      String.raw`C:\Users\me\notes.txt`,
      String.raw`\\localhost\c$\Users\me\share file.txt`,
    ]);
  });

  it.each([
    [
      "a slash written as a code in its name",
      true,
      "file:///C:/Users/me/a%2Fb%20c.txt",
      "file:///C:/Users/me/a%2Fb c.txt",
      "a%2Fb c.txt",
    ],
    [
      "a code that is no character",
      true,
      "file:///C:/Users/me/%E0%A4%A.txt",
      "file:///C:/Users/me/%E0%A4%A.txt",
      "%E0%A4%A.txt",
    ],
    [
      "a host no address can have",
      true,
      "file://local host/share/notes.txt",
      "file://local host/share/notes.txt",
      "notes.txt",
    ],
    [
      "another computer's share on macOS",
      false,
      "file://server/share/share%20file.txt",
      "file://server/share/share file.txt",
      "share file.txt",
    ],
  ])(
    "keeps a file address with %s as its address, which is no file on this computer, so the shelf refuses it by its name",
    async (_, windows, url, kept, name) => {
      const paths = await copiedFilePaths(
        [item({ "text/uri-list": url })],
        windows
      );

      expect({
        local: paths.map(isLocalAbsolutePath),
        names: paths.map((file) => path.win32.basename(file)),
        paths,
      }).toStrictEqual({ local: [false], names: [name], paths: [kept] });
    }
  );

  it("is empty for a copy of text", async () => {
    await expect(
      copiedFilePaths([item({ "text/plain": "file:///C:/a.txt" })])
    ).resolves.toStrictEqual([]);
  });
});
