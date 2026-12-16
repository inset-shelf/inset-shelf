import { beforeEach, describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { handleDownloadStats } from "./download-stats";
import { sqliteD1 } from "./sqlite-d1";
import { handleUpdateCount } from "./update-stats";

const TOKEN = "t".repeat(40);
const DAY = new Date("2026-12-16T10:00:00Z");
const NEXT = new Date("2026-12-17T10:00:00Z");
const URL_ = "https://inset-shelf.com/api/update-count";

const GOOD = {
  arch: "arm64",
  channel: "stable",
  from: "0.7.0",
  os: "mac",
  to: "0.7.1",
};

let db: ReturnType<typeof sqliteD1>;

const send = async (text: string, now = DAY): Promise<number | null> => {
  const reply = await handleUpdateCount(
    new Request(URL_, { body: text, method: "POST" }),
    { FEEDBACK_DB: db },
    now
  );

  return reply?.status ?? null;
};

const post = async (
  body: Record<string, string>,
  now = DAY
): Promise<number | null> => await send(JSON.stringify(body), now);

// Resolves to the HTTP status, so a test reads `await expect(post(...)).resolves.toBe(204)`.

const rows = (): object[] =>
  db.raw
    .prepare("SELECT * FROM update_counts ORDER BY day, to_version")
    .all()
    .map((row) => ({ ...row }));

describe(handleUpdateCount, () => {
  beforeEach(() => {
    db = sqliteD1();
  });

  it("counts a finished update per day, versions, channel and build", async () => {
    await expect(post(GOOD)).resolves.toBe(204);
    await expect(post(GOOD)).resolves.toBe(204);
    await expect(post({ ...GOOD, os: "win", arch: "x64" })).resolves.toBe(204);
    await expect(post(GOOD, NEXT)).resolves.toBe(204);

    expect(
      rows()
        .map((row) => z.object({ count: z.number() }).loose().parse(row))
        .map((row) => row.count)
    ).toStrictEqual([2, 1, 1]);
  });

  it("accepts a nightly version", async () => {
    await expect(
      post({
        ...GOOD,
        channel: "nightly",
        from: "0.7.1",
        to: "0.7.2-nightly.20261216.3",
      })
    ).resolves.toBe(204);
  });

  it("rejects text that isn't JSON", async () => {
    await expect(send("not json")).resolves.toBe(400);
    expect(rows()).toHaveLength(0);
  });

  it.each([
    { ...GOOD, os: "linux" },
    { ...GOOD, to: "latest" },
    { ...GOOD, from: "0.7.0; DROP TABLE" },
    { ...GOOD, id: "abc-123" },
    { os: "mac" },
  ])("rejects %j without storing it", async (body) => {
    await expect(post(body)).resolves.toBe(400);
    expect(rows()).toHaveLength(0);
  });

  it("rejects a large body", async () => {
    await expect(send(`{"pad":"${"x".repeat(1000)}"}`)).resolves.toBe(413);
  });

  it("answers only POST, and only its own address", async () => {
    const get = await handleUpdateCount(
      new Request(URL_),
      { FEEDBACK_DB: db },
      DAY
    );

    expect(get?.status).toBe(405);
    await expect(
      handleUpdateCount(
        new Request("https://inset-shelf.com/other", { method: "POST" }),
        { FEEDBACK_DB: db },
        DAY
      )
    ).resolves.toBeNull();
  });

  it("shows up in the report", async () => {
    await post(GOOD);

    const reply = await handleDownloadStats(
      new Request("https://inset-shelf.com/api/downloads?days=7", {
        headers: { Authorization: `Bearer ${TOKEN}` },
      }),
      { FEEDBACK_DB: db, FEEDBACK_INBOX_TOKEN: TOKEN },
      NEXT
    );

    const body = z
      .object({ updates: z.array(z.object({ count: z.number() }).loose()) })
      .parse(await reply?.json());

    expect(body.updates.map((row) => row.count)).toStrictEqual([1]);
  });
});
