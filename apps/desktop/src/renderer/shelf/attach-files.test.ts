import type { AttachResult } from "@shared/contracts";
import { AttachmentIdSchema, TextItemSchema } from "@shared/shelf";
import type { ItemId } from "@shared/shelf";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";

const uuid = (n: number): string =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const ITEM = TextItemSchema.parse({
  attachments: [],
  color: null,
  context: null,
  createdAt: "2026-11-05T10:00:00.000Z",
  description: "",
  done: false,
  due: null,
  id: uuid(1),
  kind: "text",
  sectionId: uuid(2),
  steps: [],
  text: "Call Marco",
  via: "typed",
  windows: [],
});

const ATTACHED = AttachmentIdSchema.parse(uuid(3));

const REFUSED = "Plan.png isn’t a file on this computer.";

interface Refused {
  readonly refused?: readonly string[];
}

/** What the preload answers next, and what reached main as bytes. */
interface Bridge {
  add: ({ readonly count: number; readonly ok: boolean } & Refused) | null;
  addTo: (AttachResult & Refused) | null;
  pasted: number;
  pastedTo: ItemId[];
  read: string[];
}

const bridge: Bridge = {
  add: null,
  addTo: null,
  pasted: 0,
  pastedTo: [],
  read: [],
};

/** A dropped file that notes when the page reads its bytes. */
class Dropped extends File {
  override async arrayBuffer(): Promise<ArrayBuffer> {
    bridge.read.push(this.name);

    return await super.arrayBuffer();
  }
}

const png = (name: string): File =>
  new Dropped(["png"], name, { type: "image/png" });

vi.stubGlobal("window", {
  insetFiles: {
    add: async () => await Promise.resolve(bridge.add),
    addTo: async () => await Promise.resolve(bridge.addTo),
  },
  insetShelf: {
    apply: () => {},
    pasteImage: () => {
      bridge.pasted += 1;
    },
    pasteImageTo: async ({ id }: { readonly id: ItemId }) => {
      bridge.pastedTo.push(id);

      return await Promise.resolve({ attached: [ATTACHED], message: null });
    },
  },
});

const { addDataFiles, attachDropped } = await import("./attach-files");

const ShownSchema = z.object({
  title: z.string(),
  type: z.string().optional(),
});

/** The toasts shown since `from`, as their kind and words. */
const shownSince = (from: number): string[] =>
  toast
    .getHistory()
    .slice(from)
    .flatMap((shown) => {
      const parsed = ShownSchema.safeParse(shown);

      return parsed.success
        ? [`${parsed.data.type ?? "plain"}: ${parsed.data.title}`]
        : [];
    });

describe("files dropped on the shelf", () => {
  let from = 0;

  beforeEach(() => {
    bridge.add = null;
    bridge.addTo = null;
    bridge.pasted = 0;
    bridge.pastedTo = [];
    bridge.read = [];
    from = toast.getHistory().length;
  });

  describe("files on a network share", () => {
    it("names a picture dropped on an item, and never reads its bytes", async () => {
      bridge.addTo = { attached: [], message: null, refused: ["Plan.png"] };

      await attachDropped(ITEM, [png("Plan.png")]);

      expect(bridge.read).toStrictEqual([]);
      expect(bridge.pastedTo).toStrictEqual([]);
      expect(shownSince(from)).toStrictEqual([`error: ${REFUSED}`]);
    });

    it("names a picture dropped on the shelf, and never reads its bytes", async () => {
      bridge.add = { count: 0, ok: false, refused: ["Plan.png"] };

      await addDataFiles([png("Plan.png")]);

      expect(bridge.read).toStrictEqual([]);
      expect(bridge.pasted).toBe(0);
      expect(shownSince(from)).toStrictEqual([`error: ${REFUSED}`]);
    });

    it("attaches the local file dropped beside one, and names the one left out", async () => {
      bridge.addTo = {
        attached: [ATTACHED],
        message: null,
        refused: ["Plan.png"],
      };

      await attachDropped(ITEM, [png("Local.png"), png("Plan.png")]);

      expect(bridge.read).toStrictEqual([]);

      expect(shownSince(from)).toStrictEqual([
        `error: ${REFUSED}`,
        "plain: Attached 1 file",
      ]);
    });
  });

  describe("a picture with no path on disk", () => {
    it("still attaches to an item from its bytes", async () => {
      await attachDropped(ITEM, [png("Copied.png")]);

      expect(bridge.read).toStrictEqual(["Copied.png"]);
      expect(bridge.pastedTo).toStrictEqual([ITEM.id]);
      expect(shownSince(from)).toStrictEqual(["plain: Attached 1 file"]);
    });

    it("still lands on the shelf from its bytes", async () => {
      await addDataFiles([png("Copied.png")]);

      expect(bridge.read).toStrictEqual(["Copied.png"]);
      expect(bridge.pasted).toBe(1);
      expect(shownSince(from)).toStrictEqual([]);
    });
  });
});
