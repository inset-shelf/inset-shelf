import { beforeEach, describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import type { StatsEnv } from "./download-stats";
import {
  handleDownloadStats,
  recordDownload,
  snapshotReleases,
} from "./download-stats";
import { sqliteD1 } from "./sqlite-d1";

const TOKEN = "t".repeat(40);
const AUTH = { Authorization: `Bearer ${TOKEN}` };
const DAY1 = new Date("2026-12-15T10:00:00Z");
const DAY2 = new Date("2026-12-16T10:00:00Z");

let db: ReturnType<typeof sqliteD1>;
let env: StatsEnv;

const BodySchema = z.object({
  clicks: z.array(z.object({}).loose()),
  github: z.array(
    z.object({
      added: z.number().nullable(),
      day: z.string(),
      total: z.number(),
    })
  ),
});

// node:sqlite rows have no prototype; copy them so toStrictEqual compares plain objects.
const plain = (rows: readonly object[]): object[] =>
  rows.map((row) => ({ ...row }));

const mac = { arch: "arm64", kind: "installer", os: "mac" } as const;

const reset = (): void => {
  db = sqliteD1();
  env = { FEEDBACK_DB: db, FEEDBACK_INBOX_TOKEN: TOKEN };
};

const read = async (
  query = "",
  headers: Record<string, string> = AUTH
): Promise<Response> =>
  (await handleDownloadStats(
    new Request(`https://inset-shelf.com/api/downloads${query}`, { headers }),
    env,
    DAY2
  )) ?? new Response(null, { status: 500 });

describe(recordDownload, () => {
  beforeEach(reset);

  it("adds one per click to the row of the day, version, OS and arch", async () => {
    await recordDownload(db, mac, "v0.7.1", DAY1);
    await recordDownload(db, mac, "v0.7.1", DAY1);
    await recordDownload(db, mac, "v0.7.1", DAY2);
    await recordDownload(
      db,
      { ...mac, os: "win", arch: "x64" },
      "v0.7.1",
      DAY2
    );

    const rows = db.raw
      .prepare(
        "SELECT day, os, arch, count FROM download_counts ORDER BY day, os"
      )
      .all();

    expect(plain(rows)).toStrictEqual([
      { arch: "arm64", count: 2, day: "2026-12-15", os: "mac" },
      { arch: "arm64", count: 1, day: "2026-12-16", os: "mac" },
      { arch: "x64", count: 1, day: "2026-12-16", os: "win" },
    ]);
  });

  it("stores only the counter's own columns", () => {
    const columns = db.raw
      .prepare("PRAGMA table_info(download_counts)")
      .all()
      .map((c) => c.name);

    expect(columns).toStrictEqual([
      "day",
      "version",
      "os",
      "arch",
      "kind",
      "count",
    ]);
  });

  it("uses 'unknown' without a tag and swallows a D1 failure", async () => {
    await recordDownload(db, mac, null, DAY1);

    expect(
      plain(db.raw.prepare("SELECT version FROM download_counts").all())
    ).toStrictEqual([{ version: "unknown" }]);

    const broken = {
      ...db,
      prepare: () => {
        throw new Error("D1 is down");
      },
    };

    await expect(
      recordDownload(broken, mac, "v1", DAY1)
    ).resolves.toBeUndefined();
  });
});

const releases = (total: number) =>
  Response.json([
    {
      assets: [{ download_count: total, name: "Inset-Shelf-mac-arm64.dmg" }],
      tag_name: "v0.7.1",
    },
  ]);

describe(snapshotReleases, () => {
  beforeEach(reset);

  it("stores the asset totals once per day", async () => {
    await snapshotReleases(
      db,
      DAY1,
      async () => await Promise.resolve(releases(10))
    );
    await snapshotReleases(
      db,
      DAY1,
      async () => await Promise.resolve(releases(12))
    );

    expect(
      plain(
        db.raw
          .prepare("SELECT day, tag, asset, total FROM release_asset_snapshots")
          .all()
      )
    ).toStrictEqual([
      {
        asset: "Inset-Shelf-mac-arm64.dmg",
        day: "2026-12-15",
        tag: "v0.7.1",
        total: 12,
      },
    ]);
  });

  it("fails when GitHub does", async () => {
    await expect(
      snapshotReleases(
        db,
        DAY1,
        async () => await Promise.resolve(new Response("", { status: 403 }))
      )
    ).rejects.toThrow("403");
  });
});

describe("GET /api/downloads", () => {
  beforeEach(reset);

  it("needs the token", async () => {
    const none = await read("", {});
    const wrong = await read("", { Authorization: "Bearer nope" });

    expect(none.status).toBe(401);
    expect(wrong.status).toBe(401);
  });

  it("leaves other paths alone and rejects other methods", async () => {
    await expect(
      handleDownloadStats(
        new Request("https://inset-shelf.com/docs"),
        env,
        DAY2
      )
    ).resolves.toBeNull();

    const post = await handleDownloadStats(
      new Request("https://inset-shelf.com/api/downloads", { method: "POST" }),
      env,
      DAY2
    );

    expect(post?.status).toBe(405);
  });

  it("returns clicks and the daily change of GitHub's count", async () => {
    await recordDownload(db, mac, "v0.7.1", DAY2);
    await snapshotReleases(
      db,
      DAY1,
      async () => await Promise.resolve(releases(10))
    );
    await snapshotReleases(
      db,
      DAY2,
      async () => await Promise.resolve(releases(15))
    );

    const reply = await read("?days=7");
    const body = BodySchema.parse(await reply.json());

    expect(body.clicks).toStrictEqual([
      {
        arch: "arm64",
        count: 1,
        day: "2026-12-16",
        kind: "installer",
        os: "mac",
        version: "v0.7.1",
      },
    ]);
    expect(body.github.map((r) => [r.day, r.total, r.added])).toStrictEqual([
      ["2026-12-16", 15, 5],
      ["2026-12-15", 10, null],
    ]);
  });

  it("answers CSV", async () => {
    await recordDownload(db, mac, "v0.7.1", DAY2);

    const reply = await read("?format=csv");

    expect(reply.headers.get("Content-Type")).toContain("text/csv");
    await expect(reply.text()).resolves.toBe(
      "day,version,os,arch,kind,count\n2026-12-16,v0.7.1,mac,arm64,installer,1\n"
    );
  });
});

describe("snapshotReleases pagination", () => {
  beforeEach(reset);

  it("reads every page and sends the token when given", async () => {
    const asset = { download_count: 1, name: "a.zip" };

    const pages = [
      Array.from({ length: 100 }, (_, i) => ({
        assets: [asset],
        tag_name: `v1.${i}.0`,
      })),
      [{ assets: [asset], tag_name: "v0.1.0" }],
    ];

    const seen: string[] = [];
    const auth: (string | null)[] = [];

    const fake: typeof fetch = async (url, init) => {
      seen.push(new Request(url).url);
      auth.push(new Headers(init?.headers).get("Authorization"));

      return await Promise.resolve(Response.json(pages[seen.length - 1] ?? []));
    };

    const stored = await snapshotReleases(db, DAY2, fake, "tok");

    expect(stored).toBe(101);
    expect(seen).toHaveLength(2);
    expect(seen[1]).toContain("page=2");
    expect(auth).toStrictEqual(["Bearer tok", "Bearer tok"]);
  });
});
