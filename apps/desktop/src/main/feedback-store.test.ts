import { FeedbackFileSchema } from "@shared/feedback";
import { showReleases } from "@shared/tutorial";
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

/** A feedback.json an earlier version left: notes waiting, and one sent with its words. */
const legacy = (pending: readonly string[]) =>
  JSON.stringify({
    pending: pending.map((text, index) => ({
      code: `FB-${"ABCDEFGH"[index] ?? "Z"}AAAAA`,
      createdAt: "2026-12-05T10:00:00.000Z",
      id: `note-${index}`,
      text,
    })),
    sent: [
      {
        code: "FB-SENT22",
        createdAt: "2026-12-04T10:00:00.000Z",
        id: "old",
        sentAt: "2026-12-04T11:00:00.000Z",
        text: "sent words",
      },
    ],
  });

describe(openFeedbackStore, () => {
  it("hands waiting notes over once, and keeps only their codes", async () => {
    const { files, fs } = memoryFs(
      legacy(["Quick Capture is slow", "Love the shelf"])
    );

    const store = await openFeedbackStore("/data", fs, NOW);

    const batch = store.nextBatch(ANY);

    expect(batch.notes.map((note) => note.text)).toStrictEqual([
      "Quick Capture is slow",
      "Love the shelf",
    ]);
    // Nothing counts as sent until the form has opened with it.
    expect(store.pending()).toHaveLength(2);
    await store.markSent(batch);
    expect(store.pending()).toStrictEqual([]);

    const saved = files.get("/data/feedback.json") ?? "";

    expect(FeedbackFileSchema.parse(JSON.parse(saved))).toStrictEqual({
      codes: [
        { code: "FB-SENT22", sentAt: "2026-12-04T11:00:00.000Z" },
        { code: "FB-AAAAAA", sentAt: "2026-12-05T15:00:00.000Z" },
        { code: "FB-BAAAAA", sentAt: "2026-12-05T15:00:00.000Z" },
      ],
      pending: [],
    });
    expect(
      ["Quick Capture is slow", "Love the shelf", "sent words"].filter((text) =>
        saved.includes(text)
      )
    ).toStrictEqual([]);
  });

  it("drops the words of notes already sent as soon as it opens", async () => {
    const { files, fs } = memoryFs(legacy([]));
    const store = await openFeedbackStore("/data", fs, NOW);

    expect(files.get("/data/feedback.json")).not.toContain("sent words");
    expect(store.isYours("FB-SENT22")).toBeTruthy();
  });

  it("starts empty from a missing or damaged file", async () => {
    const missing = await openFeedbackStore("/data", memoryFs().fs, NOW);
    const damaged = await openFeedbackStore("/data", memoryFs("{oops").fs, NOW);

    expect([missing.pending(), damaged.pending()]).toStrictEqual([[], []]);
    expect(missing.nextBatch(ANY).notes).toStrictEqual([]);
  });

  it("keeps what didn't fit of a long note for the next send, under the same code", async () => {
    const store = await openFeedbackStore(
      "/data",
      memoryFs(legacy(["first part second part"])).fs,
      NOW
    );

    const first = store.nextBatch(
      ([note]) => (note?.text.length ?? 0) <= "first part".length
    );

    await store.markSent(first);

    expect(store.pending().map((note) => note.text)).toStrictEqual([
      "second part",
    ]);
    expect(store.nextBatch(ANY).notes.map((note) => note.code)).toStrictEqual(
      first.notes.map((note) => note.code)
    );
  });

  it("knows the codes a plain Send carried, and no others", async () => {
    const { fs } = memoryFs();
    const store = await openFeedbackStore("/data", fs, NOW);

    await store.keepCode("FB-PLAIN2");

    const again = await openFeedbackStore("/data", fs, NOW);

    expect([
      again.isYours("FB-PLAIN2"),
      again.isYours("FB-OTHER2"),
    ]).toStrictEqual([true, false]);
  });

  it("marks only the change a shipped code asked for as this person's", async () => {
    const store = await openFeedbackStore("/data", memoryFs().fs, NOW);

    await store.keepCode("FB-THEME2");

    const [release] = showReleases(
      [
        {
          changes: [
            {
              kind: "feature",
              requestedBy: ["FB-THEME2"],
              text: "Inset follows your system's dark mode.",
              title: "Dark theme",
            },
            {
              kind: "feature",
              requestedBy: ["FB-OTHER2"],
              text: "Sections can be colored.",
              title: "Section colors",
            },
          ],
          version: "0.6.0",
        },
      ],
      store.isYours
    );

    expect(release?.changes.map((change) => change.ask)).toStrictEqual([
      { by: "you" },
      { by: "others" },
    ]);
  });

  it("gives notes saved before codes a code once, and keeps it", async () => {
    const { files, fs } = memoryFs(
      JSON.stringify({
        pending: [{ createdAt: "x", id: "a", text: "left over" }],
        sent: [],
      })
    );

    const first = await openFeedbackStore("/data", fs, NOW);
    const saved = files.get("/data/feedback.json");
    const again = await openFeedbackStore("/data", fs, NOW);

    expect(first.pending()[0]?.code).toMatch(/^FB-[A-Z0-9]{6}$/u);
    expect(again.pending()).toStrictEqual(first.pending());
    expect(files.get("/data/feedback.json")).toBe(saved);
  });

  it("changes nothing when the file can't be written", async () => {
    const { fs } = memoryFs(legacy(["kept"]));
    const store = await openFeedbackStore("/data", fs, NOW);

    const failing = {
      ...fs,
      writeAtomic: async () => {
        await Promise.reject(new Error("disk full"));
      },
    };

    const broken = await openFeedbackStore("/data", failing, NOW);

    await expect(broken.keepCode("FB-LOST22")).rejects.toThrow("disk full");
    await expect(broken.markSent(broken.nextBatch(ANY))).rejects.toThrow(
      "disk full"
    );
    expect(broken.pending().map((note) => note.text)).toStrictEqual(["kept"]);
    expect(broken.isYours("FB-LOST22")).toBeFalsy();
    expect(store.pending()).toHaveLength(1);
  });
});
