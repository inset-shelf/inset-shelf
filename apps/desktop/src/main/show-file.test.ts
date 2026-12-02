import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, describe, expect, it } from "vite-plus/test";

import { foundAt, showFile } from "./show-file";
import type { Found, ShowSystem } from "./show-file";

const MAC = "/Users/someone/Projects/a.pdf";
const WINDOWS = "C:\\Users\\someone\\Documents\\a.pdf";

/** What the system was asked to do, in order, with what each path holds. */
const system = (
  found: Readonly<Record<string, Found>>,
  opened = ""
): ShowSystem & { readonly asked: string[]; readonly looked: string[] } => {
  const asked: string[] = [];
  const looked: string[] = [];

  return {
    asked,
    foundAt: async (at) => {
      looked.push(at);

      return await Promise.resolve(found[at] ?? "gone");
    },
    looked,
    notify: (message) => {
      asked.push(`say ${message}`);
    },
    openFolder: async (folder) => {
      asked.push(`open ${folder}`);

      return await Promise.resolve(opened);
    },
    reveal: (file) => {
      asked.push(`reveal ${file}`);
    },
  };
};

describe(showFile, () => {
  it.each([
    [MAC, "/Users/someone/Projects"],
    [WINDOWS, "C:\\Users\\someone\\Documents"],
  ])("shows %s in its folder while it is there", async (origin, folder) => {
    const asked = system({ [folder]: "folder", [origin]: "file" });

    await showFile(origin, asked);

    expect(asked.asked).toStrictEqual([`reveal ${origin}`]);
  });

  it.each([
    ["\\\\server\\share\\Specs\\a.pdf", "\\\\server\\share\\Specs"],
    ["//server/share/Specs/a.pdf", "//server/share/Specs"],
  ])(
    "says %s can't be shown, and neither looks at the disk nor opens anything for a network share",
    async (share, folder) => {
      const asked = system({ [folder]: "folder", [share]: "gone" });

      await showFile(share, asked);

      expect(asked.asked).toStrictEqual([
        "say Inset only shows files on this computer",
      ]);
      expect(asked.looked).toStrictEqual([]);
    }
  );

  it("opens the folder of a moved file on a Mac when a backslash in the folder's name follows “.app”: that is one folder, and no app", async () => {
    const folder = "/Users/someone/Reports.app\\2026";
    const asked = system({ [folder]: "folder" });

    await showFile(`${folder}/a.pdf`, asked);

    expect(asked.asked).toStrictEqual([
      "say a.pdf is no longer at this path, so Inset opens its folder",
      `open ${folder}`,
    ]);
  });

  it("shows the file when the disk won't say whether it is there", async () => {
    const asked = system({ [MAC]: "unsure" });

    await showFile(MAC, asked);

    expect(asked.asked).toStrictEqual([`reveal ${MAC}`]);
  });

  it.each([
    [MAC, "/Users/someone/Projects"],
    [WINDOWS, "C:\\Users\\someone\\Documents"],
  ])(
    "opens the folder of %s once the file has moved, and says so",
    async (origin, folder) => {
      const asked = system({ [folder]: "folder" });

      await showFile(origin, asked);

      expect(asked.asked).toStrictEqual([
        "say a.pdf is no longer at this path, so Inset opens its folder",
        `open ${folder}`,
      ]);
    }
  );

  it("opens the folder when a folder now has the file's name", async () => {
    const asked = system({
      "/Users/someone/Projects": "folder",
      [MAC]: "folder",
    });

    await showFile(MAC, asked);

    expect(asked.asked).toStrictEqual([
      "say a.pdf is no longer at this path, so Inset opens its folder",
      "open /Users/someone/Projects",
    ]);
  });

  it.each([
    ["/Applications/Foo.app/x.txt", "/Applications/Foo.app"],
    ["/Applications/Foo.APP/x.txt", "/Applications/Foo.APP"],
    [
      "/Applications/Foo.app/Contents/Resources/x.txt",
      "/Applications/Foo.app/Contents/Resources",
    ],
    [
      "/Applications/Foo.app/Contents/../x.txt",
      "/Applications/Foo.app/Contents/..",
    ],
    ["C:\\Apps\\Foo.app\\x.txt", "C:\\Apps\\Foo.app"],
    ["C:/Apps/Foo.app/Contents/x.txt", "C:/Apps/Foo.app/Contents"],
  ])(
    "shows the folder of %s, an app or in one, and never opens it",
    async (origin, folder) => {
      const asked = system({ [folder]: "folder" });

      await showFile(origin, asked);

      expect(asked.asked).toStrictEqual([
        "say x.txt is no longer at this path, so Inset shows its folder",
        `reveal ${folder}`,
      ]);
    }
  );

  it("says so when the folder won't open", async () => {
    const asked = system(
      { "/Users/someone/Projects": "folder" },
      "Failed to open path"
    );

    await showFile(MAC, asked);

    expect(asked.asked).toStrictEqual([
      "say a.pdf is no longer at this path, so Inset opens its folder",
      "open /Users/someone/Projects",
      "say Couldn’t open the folder a.pdf was in",
    ]);
  });

  it.each([MAC, WINDOWS])(
    "says the file and its folder are gone, and opens nothing: %s",
    async (origin) => {
      const asked = system({});

      await showFile(origin, asked);

      expect(asked.asked).toStrictEqual([
        "say a.pdf and its folder are no longer at this path",
      ]);
    }
  );

  it("counts a file where the folder was as gone", async () => {
    const asked = system({ "/Users/someone/Projects": "file" });

    await showFile(MAC, asked);

    expect(asked.asked).toStrictEqual([
      "say a.pdf and its folder are no longer at this path",
    ]);
  });
});

describe(foundAt, () => {
  const dir = mkdtempSync(path.join(tmpdir(), "inset-show-file-"));
  const file = path.join(dir, "a.pdf");

  writeFileSync(file, "pdf");

  afterAll(() => {
    rmSync(dir, { force: true, recursive: true });
  });

  it("finds a file, a folder and nothing", async () => {
    await expect(foundAt(file)).resolves.toBe("file");
    await expect(foundAt(dir)).resolves.toBe("folder");
    await expect(foundAt(path.join(dir, "b.pdf"))).resolves.toBe("gone");
    await expect(foundAt(path.join(file, "b.pdf"))).resolves.toBe("gone");
  });

  it.each(["EPERM", "EACCES", "EIO"])(
    "is unsure when the disk says %s",
    async (code) => {
      const refused = async () => {
        await Promise.resolve();

        throw Object.assign(new Error(code), { code });
      };

      await expect(foundAt(file, refused)).resolves.toBe("unsure");
    }
  );
});
