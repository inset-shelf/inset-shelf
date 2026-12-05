import { FeedbackFileSchema } from "@shared/feedback";
import { describe, expect, it } from "vite-plus/test";

import { openFeedbackStore } from "./feedback-store";

const memoryFs = (initial: string | null = null) => {
  const files = new Map<string, string>();

  if (initial !== null) {
    files.set("/data/feedback.json", initial);
  }

  return {
    files,
    fs: {
      readFile: async (file: string) => {
        const text = files.get(file);

        if (text === undefined) {
          throw new Error("missing");
        }

        return await Promise.resolve(text);
      },
      writeAtomic: async (file: string, data: string | Uint8Array) => {
        files.set(file, String(data));
        await Promise.resolve();
      },
    },
  };
};

const NOW = () => new Date("2026-12-05T15:00:00.000Z");

const ANY = (): boolean => true;

describe(openFeedbackStore, () => {
  it("keeps notes until a send takes them, and keeps the sent ones", async () => {
    const { files, fs } = memoryFs();
    const store = await openFeedbackStore("/data", fs, NOW);

    await store.add("Quick Capture is slow");
    await store.add("Love the shelf");

    expect(store.pending().map((note) => note.text)).toStrictEqual([
      "Quick Capture is slow",
      "Love the shelf",
    ]);
    const batch = store.nextBatch(ANY);

    expect(batch.text).toBe("Quick Capture is slow\n\nLove the shelf");
    // Nothing counts as sent until the form has opened with it.
    expect(store.pending()).toHaveLength(2);
    await store.markSent(batch);
    expect(store.pending()).toStrictEqual([]);

    const saved = FeedbackFileSchema.parse(
      JSON.parse(files.get("/data/feedback.json") ?? "{}")
    );

    expect(
      saved.sent.map(({ sentAt, text }) => ({ sentAt, text }))
    ).toStrictEqual([
      { sentAt: "2026-12-05T15:00:00.000Z", text: "Quick Capture is slow" },
      { sentAt: "2026-12-05T15:00:00.000Z", text: "Love the shelf" },
    ]);
  });

  it("starts empty from a missing or damaged file", async () => {
    const missing = await openFeedbackStore("/data", memoryFs().fs, NOW);
    const damaged = await openFeedbackStore("/data", memoryFs("{oops").fs, NOW);

    expect([missing.pending(), damaged.pending()]).toStrictEqual([[], []]);
    expect(missing.nextBatch(ANY).ids).toStrictEqual([]);
  });

  it("reads the notes a previous run left", async () => {
    const store = await openFeedbackStore(
      "/data",
      memoryFs(
        JSON.stringify({
          pending: [{ createdAt: "x", id: "a", text: "left over" }],
          sent: [],
        })
      ).fs,
      NOW
    );

    expect(store.pending().map((note) => note.text)).toStrictEqual([
      "left over",
    ]);
  });

  it("keeps what didn't fit of a long note for the next send", async () => {
    const store = await openFeedbackStore("/data", memoryFs().fs, NOW);

    await store.add("first part second part");
    await store.markSent(
      store.nextBatch((text) => text.length <= "first part".length)
    );

    expect(store.pending().map((note) => note.text)).toStrictEqual([
      "second part",
    ]);
  });

  it("changes nothing when the file can't be written", async () => {
    const { fs } = memoryFs();
    const store = await openFeedbackStore("/data", fs, NOW);

    await store.add("kept");

    const failing = {
      ...fs,
      writeAtomic: async () => {
        await Promise.reject(new Error("disk full"));
      },
    };

    const broken = await openFeedbackStore("/data", failing, NOW);

    await expect(broken.add("lost")).rejects.toThrow("disk full");
    await expect(broken.markSent(broken.nextBatch(ANY))).rejects.toThrow(
      "disk full"
    );
    expect(broken.pending().map((note) => note.text)).toStrictEqual(["kept"]);
    expect(store.pending()).toHaveLength(1);
  });
});
