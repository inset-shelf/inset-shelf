import type { AttachResult } from "@shared/contracts";
import { shelfContract } from "@shared/contracts";
import { textEntry } from "@shared/fixtures/entries";
import { AttachmentIdSchema } from "@shared/shelf";
import type { ItemId } from "@shared/shelf";
import { isValidElement } from "react";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const uuid = (n: number): string =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const note = textEntry({
  createdAt: "2026-11-25T10:00:00.000Z",
  id: uuid(1),
  sectionId: uuid(900),
  text: "Quote from the movers",
});

const ATTACHED = AttachmentIdSchema.parse(uuid(50));

const REFUSED = "Plan.png isn’t a file on this computer.";

interface Refused {
  readonly refused?: readonly string[];
}

/** What reached main's addFilesTo handler: only input its contract accepts, as ipc-kit.ts checks it. */
const reached: unknown[] = [];

/** Every file has a path on this computer: the preload turns each into its path, and main refuses input its contract doesn't accept. */
const toMain = async (
  id: ItemId,
  files: readonly File[]
): Promise<AttachResult> => {
  await Promise.resolve();

  const input = {
    id,
    paths: files.map((file) => `/Users/anna/Photos/${file.name}`),
  };

  if (!shelfContract.methods.addFilesTo.input.safeParse(input).success) {
    throw new Error(
      "Error invoking remote method 'shelf:addFilesTo': shelf.addFilesTo rejected: invalid input"
    );
  }

  reached.push(input);

  return { attached: [ATTACHED], message: null };
};

/** The shelf window's preload, as src/preload/shelf.ts gives it: each test says what it answers. Null is its answer when no file has a path on disk. */
interface Preload {
  add: () =>
    | ({ readonly count: number; readonly ok: boolean } & Refused)
    | null;
  addTo: (
    id: ItemId,
    files: readonly File[]
  ) => Promise<(AttachResult & Refused) | null>;
}

const preload: Preload = { add: () => null, addTo: toMain };

/** What reached main as a picture's bytes, and the files whose bytes the page read. */
interface Bytes {
  pasted: number;
  pastedTo: ItemId[];
  read: string[];
}

const bytes: Bytes = { pasted: 0, pastedTo: [], read: [] };

/** A dropped file that notes when the page reads its bytes. */
class Dropped extends File {
  override async arrayBuffer(): Promise<ArrayBuffer> {
    bytes.read.push(this.name);

    return await super.arrayBuffer();
  }
}

const png = (name: string): File =>
  new Dropped(["png"], name, { type: "image/png" });

vi.stubGlobal("window", {
  insetFiles: {
    add: async () => await Promise.resolve(preload.add()),
    addTo: async (id: ItemId, files: readonly File[]) =>
      await preload.addTo(id, files),
  },
  insetShelf: {
    apply: () => {},
    pasteImage: () => {
      bytes.pasted += 1;
    },
    pasteImageTo: async ({ id }: { readonly id: ItemId }) => {
      bytes.pastedTo.push(id);

      return await Promise.resolve({ attached: [ATTACHED], message: null });
    },
  },
});

const { addDataFiles, attachDropped } = await import("./attach-files");

const photos = (count: number): File[] =>
  Array.from({ length: count }, (_, n) => new File([], `photo-${n}.png`));

/** The words of a toast's title drawn as an element, as an Undo line is: what the user reads. */
const words = (title: ReactElement): string =>
  renderToStaticMarkup(title).replaceAll(/<[^>]+>/gu, "");

/** The toasts the shelf showed since `from`: what each said, and how. */
const toastsSince = (from: number) =>
  toast
    .getHistory()
    .slice(from)
    .flatMap((each) =>
      "dismiss" in each
        ? []
        : [
            {
              title: isValidElement(each.title)
                ? words(each.title)
                : each.title,
              type: each.type,
            },
          ]
    );

describe("files dropped on an open item", () => {
  beforeEach(() => {
    preload.addTo = toMain;
  });

  it("says how many files one drop can bring, and asks main for nothing, when more are dropped", async () => {
    const from = toast.getHistory().length;

    reached.length = 0;

    await expect(attachDropped(note, photos(51))).resolves.toBeUndefined();
    expect({ reached, toasts: toastsSince(from) }).toStrictEqual({
      reached: [],
      toasts: [
        {
          title:
            "Nothing was attached. Drop or paste up to 50 files at a time.",
          type: "error",
        },
      ],
    });
  });

  it("hands main a drop of as many files as one can bring", async () => {
    reached.length = 0;

    await attachDropped(note, photos(50));
    expect(reached).toHaveLength(1);
  });
});

describe("files the preload sorted by where they are", () => {
  let from = 0;

  beforeEach(() => {
    preload.add = () => null;
    preload.addTo = async () => await Promise.resolve(null);
    bytes.pasted = 0;
    bytes.pastedTo = [];
    bytes.read = [];
    from = toast.getHistory().length;
  });

  it("names a picture on a network share dropped on an item, and never reads its bytes", async () => {
    preload.addTo = async () =>
      await Promise.resolve({
        attached: [],
        message: null,
        refused: ["Plan.png"],
      });

    await attachDropped(note, [png("Plan.png")]);

    expect({ bytes, toasts: toastsSince(from) }).toStrictEqual({
      bytes: { pasted: 0, pastedTo: [], read: [] },
      toasts: [{ title: REFUSED, type: "error" }],
    });
  });

  it("names a picture on a network share dropped on the shelf, and never reads its bytes", async () => {
    preload.add = () => ({ count: 0, ok: false, refused: ["Plan.png"] });

    await addDataFiles([png("Plan.png")]);

    expect({ bytes, toasts: toastsSince(from) }).toStrictEqual({
      bytes: { pasted: 0, pastedTo: [], read: [] },
      toasts: [{ title: REFUSED, type: "error" }],
    });
  });

  it("attaches the local file dropped beside one on a network share, and names the one left out", async () => {
    preload.addTo = async () =>
      await Promise.resolve({
        attached: [ATTACHED],
        message: null,
        refused: ["Plan.png"],
      });

    await attachDropped(note, [png("Local.png"), png("Plan.png")]);

    expect({ bytes, toasts: toastsSince(from) }).toStrictEqual({
      bytes: { pasted: 0, pastedTo: [], read: [] },
      toasts: [
        { title: REFUSED, type: "error" },
        {
          title: "Attached 1 file to “Quote from the movers”",
          type: undefined,
        },
      ],
    });
  });

  it("still attaches a picture with no path on disk to an item from its bytes", async () => {
    await attachDropped(note, [png("Copied.png")]);

    expect({ bytes, toasts: toastsSince(from) }).toStrictEqual({
      bytes: { pasted: 0, pastedTo: [note.id], read: ["Copied.png"] },
      toasts: [
        {
          title: "Attached 1 file to “Quote from the movers”",
          type: undefined,
        },
      ],
    });
  });

  it("still lands a picture with no path on disk on the shelf from its bytes", async () => {
    await addDataFiles([png("Copied.png")]);

    expect({ bytes, toasts: toastsSince(from) }).toStrictEqual({
      bytes: { pasted: 1, pastedTo: [], read: ["Copied.png"] },
      toasts: [],
    });
  });
});
