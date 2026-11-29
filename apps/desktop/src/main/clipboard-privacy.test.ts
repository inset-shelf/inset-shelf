import { describe, expect, it } from "vite-plus/test";

import {
  isConcealedClipboard,
  ConcealedClipboardError,
  itemsConcealed,
  rawFormat,
  readUnconcealed,
} from "./clipboard-privacy";

const DWORD = (value: number): Buffer => {
  const buffer = Buffer.alloc(4);

  buffer.writeUInt32LE(value);

  return buffer;
};

describe(isConcealedClipboard, () => {
  it.each([
    "org.nspasteboard.ConcealedType",
    "org.nspasteboard.TransientType",
    "ExcludeClipboardContentFromMonitorProcessing",
    "Clipboard Viewer Ignore",
  ])("treats %s as private, bare or as Electron names it", (mark) => {
    expect(isConcealedClipboard(["text/plain", mark])).toBeTruthy();
    expect(isConcealedClipboard(["text/plain", rawFormat(mark)])).toBeTruthy();
  });

  it("ignores ordinary clipboards", () => {
    expect(isConcealedClipboard([])).toBeFalsy();
    expect(
      isConcealedClipboard(["text/plain", "text/html", "image/png"])
    ).toBeFalsy();
  });

  it.each(["CanIncludeInClipboardHistory", "CanUploadToCloudClipboard"])(
    "treats %s as private only with the value 0",
    (mark) => {
      expect(
        isConcealedClipboard([rawFormat(mark)], () => DWORD(0))
      ).toBeTruthy();
      expect(
        isConcealedClipboard([rawFormat(mark)], () => DWORD(1))
      ).toBeFalsy();
    }
  );

  it("treats a 0/1 mark it can't read as private", () => {
    expect(isConcealedClipboard(["CanIncludeInClipboardHistory"])).toBeTruthy();
    expect(
      isConcealedClipboard(["CanIncludeInClipboardHistory"], () => {
        throw new Error("no");
      })
    ).toBeTruthy();
  });
});

const item = (marks: Readonly<Record<string, Buffer>>) => ({
  getType: async (type: string) =>
    await Promise.resolve(new Blob([marks[type] ?? ""])),
  types: Object.keys(marks),
});

describe(itemsConcealed, () => {
  it("reads the value of a Windows 0/1 mark", async () => {
    const history = rawFormat("CanIncludeInClipboardHistory");

    await expect(
      itemsConcealed([item({ [history]: DWORD(0) })])
    ).resolves.toBeTruthy();
    await expect(
      itemsConcealed([item({ [history]: DWORD(1) })])
    ).resolves.toBeFalsy();
  });

  it("finds a mark on any item", async () => {
    await expect(
      itemsConcealed([
        item({ "text/plain": Buffer.from("a") }),
        item({
          [rawFormat("org.nspasteboard.ConcealedType")]: Buffer.from(""),
        }),
      ])
    ).resolves.toBeTruthy();
    await expect(
      itemsConcealed([item({ "text/plain": Buffer.from("a") })])
    ).resolves.toBeFalsy();
  });
});

/**
 * The system clipboard as Electron reads it: the format list is taken at once, but each format's data is
 * fetched from the clipboard as it is when asked for. `onRead` runs after each format list is taken.
 */
const liveClipboard = (
  initial: Readonly<Record<string, string>>,
  onRead: (
    reads: number,
    set: (next: Readonly<Record<string, string>>) => void
  ) => void
) => {
  let current = initial;
  let reads = 0;

  const set = (next: Readonly<Record<string, string>>): void => {
    current = next;
  };

  return async () => {
    reads += 1;

    const types = Object.keys(current);

    onRead(reads, set);

    return await Promise.resolve([
      {
        getType: async (type: string) =>
          await Promise.resolve(new Blob([current[type] ?? ""])),
        types,
      },
    ]);
  };
};

const concealed = {
  [rawFormat("org.nspasteboard.ConcealedType")]: "",
  "text/html": "<b>hunter2</b>",
  "text/plain": "hunter2",
};

describe(readUnconcealed, () => {
  it("returns every format of an unmarked clipboard", async () => {
    const read = liveClipboard({ "text/plain": "notes" }, () => {});
    const contents = await readUnconcealed(read);
    const text = contents?.[0]?.["text/plain"];

    expect(text instanceof Blob ? await text.text() : null).toBe("notes");
  });

  it("refuses a private clipboard", async () => {
    await expect(
      readUnconcealed(liveClipboard(concealed, () => {}))
    ).rejects.toBeInstanceOf(ConcealedClipboardError);
  });

  it("refuses data a password manager copied after the marks were checked", async () => {
    // The list was unmarked; the private copy lands before its data is read.
    const read = liveClipboard(
      { "text/html": "<i>notes</i>", "text/plain": "notes" },
      (reads, set) => {
        if (reads === 1) {
          set(concealed);
        }
      }
    );

    await expect(readUnconcealed(read)).rejects.toBeInstanceOf(
      ConcealedClipboardError
    );
  });

  it("refuses private data read in between two unmarked lists of the same formats", async () => {
    // The list is unmarked; a private copy lands before its data is read, and an unmarked copy with the
    // same formats replaces it before the clipboard is listed again.
    let current = "notes";
    let lists = 0;
    let dataReads = 0;

    const read = async () => {
      lists += 1;

      if (lists === 1) {
        current = "hunter2";
      }

      return await Promise.resolve([
        {
          getType: async () => {
            dataReads += 1;

            const value = current;

            if (dataReads === 1) {
              current = "notes";
            }

            return await Promise.resolve(new Blob([value]));
          },
          types: ["text/plain"],
        },
      ]);
    };

    await expect(readUnconcealed(read)).resolves.toBeNull();
  });

  it("reads once when the change counter held still", async () => {
    let lists = 0;

    const read = liveClipboard({ "text/plain": "notes" }, () => {
      lists += 1;
    });

    const contents = await readUnconcealed(
      read,
      async () => await Promise.resolve(7)
    );

    const text = contents?.[0]?.["text/plain"];

    expect(text instanceof Blob ? await text.text() : null).toBe("notes");
    expect(lists).toBe(1);
  });

  it("refuses private data read under an unmarked list when the change counter moved", async () => {
    // A private copy lands between the list and its data, and an unmarked copy with the same formats
    // replaces it before anything is listed again: only the counter shows the clipboard changed.
    let sequence = 1;

    const read = async () =>
      await Promise.resolve([
        {
          getType: async () => {
            // The private copy, then the unmarked one: two changes while the data is read.
            sequence += 2;

            return await Promise.resolve(new Blob(["hunter2"]));
          },
          types: ["text/plain"],
        },
      ]);

    await expect(
      readUnconcealed(read, async () => await Promise.resolve(sequence))
    ).resolves.toBeNull();
  });

  it("falls back to reading twice when the change counter can't be read after", async () => {
    let calls = 0;
    let lists = 0;

    const read = liveClipboard({ "text/plain": "notes" }, () => {
      lists += 1;
    });

    const contents = await readUnconcealed(read, async () => {
      calls += 1;

      return await Promise.resolve(calls === 1 ? 7 : null);
    });

    expect(contents).not.toBeNull();
    expect(lists).toBe(3);
  });

  it("compares large data without holding it whole", async () => {
    const big = new Uint8Array(3 * 1024 * 1024 + 5).fill(7);
    const changed = Uint8Array.from(big);

    changed[changed.length - 1] = 8;

    let reads = 0;

    const read = async () =>
      await Promise.resolve([
        {
          getType: async () => {
            reads += 1;

            return await Promise.resolve(
              new Blob([reads === 1 ? big : changed])
            );
          },
          types: ["image/png"],
        },
      ]);

    await expect(readUnconcealed(read)).resolves.toBeNull();
  });

  it("returns null when the clipboard changed while it was read", async () => {
    const read = liveClipboard({ "text/plain": "notes" }, (reads, set) => {
      if (reads === 1) {
        set({ "text/html": "<i>new</i>", "text/plain": "new" });
      }
    });

    await expect(readUnconcealed(read)).resolves.toBeNull();
  });
});

describe("expander marks", () => {
  it("does not treat AutoGeneratedType as private", () => {
    expect(
      isConcealedClipboard(["text/plain", "org.nspasteboard.AutoGeneratedType"])
    ).toBeFalsy();
  });
});
