import { describe, expect, it } from "vite-plus/test";

import {
  isConcealedClipboard,
  ConcealedClipboardError,
  itemsConcealed,
  rawFormat,
  readUnconcealed,
} from "./clipboard-privacy";
import { UnverifiedClipboardError } from "./clipboard-unverified";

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

/** A change counter that stays at `value`, or moves by one each time `bump()` is called. */
const counter = (initial = 7) => {
  let value = initial;

  return {
    bump: () => {
      value += 1;
    },
    read: async () => await Promise.resolve(value),
  };
};

describe(readUnconcealed, () => {
  it("returns every format of an unmarked clipboard, from one read", async () => {
    let lists = 0;

    const read = liveClipboard({ "text/plain": "notes" }, () => {
      lists += 1;
    });

    const read7 = await readUnconcealed(read, counter().read);
    const text = read7?.contents[0]?.["text/plain"];

    expect(read7?.sequence).toBe(7);

    expect(text instanceof Blob ? await text.text() : null).toBe("notes");
    expect(lists).toBe(1);
  });

  it("refuses a private clipboard", async () => {
    await expect(
      readUnconcealed(
        liveClipboard(concealed, () => {}),
        counter().read
      )
    ).rejects.toBeInstanceOf(ConcealedClipboardError);
  });

  it("doesn't vouch for a private clipboard that changed while its marks were read", async () => {
    // A newer private copy from another app lands during the read: the marked item can't be told apart
    // from the copy the counter saw before it, so it is neither treated as that copy nor put back over.
    const sequence = counter();

    const read = liveClipboard(concealed, () => {
      sequence.bump();
    });

    await expect(readUnconcealed(read, sequence.read)).rejects.toBeInstanceOf(
      UnverifiedClipboardError
    );
  });

  it("doesn't vouch for a private clipboard when the counter can't be read after its marks", async () => {
    let calls = 0;

    await expect(
      readUnconcealed(
        liveClipboard(concealed, () => {}),
        async () => {
          calls += 1;

          return await Promise.resolve(calls === 1 ? 7 : null);
        }
      )
    ).rejects.toBeInstanceOf(UnverifiedClipboardError);
  });

  it("refuses private data read under an unmarked list when the change counter moved", async () => {
    // A private copy lands between the list and its data, and an unmarked copy with the same formats
    // replaces it before anything is listed again: only the counter shows the clipboard changed.
    const sequence = counter();

    const read = async () =>
      await Promise.resolve([
        {
          getType: async () => {
            sequence.bump();
            sequence.bump();

            return await Promise.resolve(new Blob(["hunter2"]));
          },
          types: ["text/plain"],
        },
      ]);

    await expect(readUnconcealed(read, sequence.read)).resolves.toBeNull();
  });

  it("refuses a read the change counter can't vouch for before it", async () => {
    const read = liveClipboard({ "text/plain": "notes" }, () => {});

    await expect(
      readUnconcealed(read, async () => await Promise.resolve(null))
    ).rejects.toBeInstanceOf(UnverifiedClipboardError);
  });

  it("refuses a read the change counter can't vouch for after it", async () => {
    let calls = 0;
    const read = liveClipboard({ "text/plain": "notes" }, () => {});

    await expect(
      readUnconcealed(read, async () => {
        calls += 1;

        return await Promise.resolve(calls === 1 ? 7 : null);
      })
    ).rejects.toBeInstanceOf(UnverifiedClipboardError);
  });

  it("refuses a read when the change counter fails", async () => {
    const read = liveClipboard({ "text/plain": "notes" }, () => {});

    await expect(
      readUnconcealed(read, async () => await Promise.reject(new Error("gone")))
    ).rejects.toBeInstanceOf(UnverifiedClipboardError);
  });
});

describe("expander marks", () => {
  it("does not treat AutoGeneratedType as private", () => {
    expect(
      isConcealedClipboard(["text/plain", "org.nspasteboard.AutoGeneratedType"])
    ).toBeFalsy();
  });
});
