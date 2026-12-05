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
    await expect(store.takeBatch()).resolves.toBe(
      "Quick Capture is slow\n\nLove the shelf"
    );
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
    await expect(missing.takeBatch()).resolves.toBe("");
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
});
