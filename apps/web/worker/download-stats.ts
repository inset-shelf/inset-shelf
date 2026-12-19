// Anonymous download counting (#198). A click on /download/:target adds 1 to the
// row of that day, release, OS, architecture and kind of file. Nothing about the
// visitor is stored, and a failure here never stops the download.
import { z } from "zod";

import type { D1Database } from "./d1";
import { authorized } from "./feedback";

const RELEASES_API =
  "https://api.github.com/repos/inset-shelf/inset-shelf/releases";

const PAGE = 100;

// A stop for a loop that never ends; 2,000 releases is far beyond this project.
const MAX_PAGES = 20;

export interface DownloadCount {
  readonly os: string;
  readonly arch: string;
  readonly kind: "installer" | "zip";
}

export interface StatsEnv {
  readonly FEEDBACK_DB: D1Database;
  readonly FEEDBACK_INBOX_TOKEN?: string;
}

/** The UTC day of a date, such as `2026-12-16`. */
export const dayOf = (date: Date): string => date.toISOString().slice(0, 10);

/** Adds one download for today. Resolves quietly if D1 fails. */
export const recordDownload = async (
  db: D1Database,
  count: DownloadCount,
  tag: string | null,
  now: Date
): Promise<void> => {
  try {
    await db
      .prepare(
        `INSERT INTO download_counts (day, version, os, arch, kind, count)
         VALUES (?, ?, ?, ?, ?, 1)
         ON CONFLICT (day, version, os, arch, kind) DO UPDATE SET count = count + 1`
      )
      .bind(dayOf(now), tag ?? "unknown", count.os, count.arch, count.kind)
      .run();
  } catch {
    // Counting is best effort.
  }
};

const ReleasesSchema = z.array(
  z.object({
    assets: z.array(z.object({ download_count: z.number(), name: z.string() })),
    tag_name: z.string(),
  })
);

type Releases = z.infer<typeof ReleasesSchema>;

const readPage = async (
  fetchImpl: typeof fetch,
  token: string | undefined,
  page: number
): Promise<Releases> => {
  const headers = new Headers({
    Accept: "application/vnd.github+json",
    "User-Agent": "inset-shelf-download-snapshot",
  });

  if (token !== undefined && token !== "") {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const reply = await fetchImpl(
    `${RELEASES_API}?per_page=${PAGE}&page=${page}`,
    { headers }
  );

  if (!reply.ok) {
    throw new Error(`GitHub answered ${reply.status}`);
  }

  return ReleasesSchema.parse(await reply.json());
};

/** Every page of releases from `page` on, until a short page ends the list. */
const readReleases = async (
  fetchImpl: typeof fetch,
  token: string | undefined,
  page = 1
): Promise<Releases> => {
  const batch = await readPage(fetchImpl, token, page);

  return batch.length < PAGE || page >= MAX_PAGES
    ? batch
    : [...batch, ...(await readReleases(fetchImpl, token, page + 1))];
};

/**
 * The cron job: stores GitHub's download_count of every release asset for today.
 * Reads every page of releases; `token` (optional, no scopes needed) avoids the
 * low rate limit of unauthenticated calls from shared Cloudflare addresses.
 */
export const snapshotReleases = async (
  db: D1Database,
  now: Date,
  fetchImpl: typeof fetch = fetch,
  token?: string
): Promise<number> => {
  const releases = await readReleases(fetchImpl, token);
  const day = dayOf(now);

  const statements = releases.flatMap((release) =>
    release.assets.map((asset) =>
      db
        .prepare(
          `INSERT INTO release_asset_snapshots (day, tag, asset, total)
           VALUES (?, ?, ?, ?)
           ON CONFLICT (day, tag, asset) DO UPDATE SET total = excluded.total`
        )
        .bind(day, release.tag_name, asset.name, asset.download_count)
    )
  );

  if (statements.length > 0) {
    await db.batch(statements);
  }

  return statements.length;
};

const RowsSchema = z.array(
  z.object({
    arch: z.string(),
    count: z.number(),
    day: z.string(),
    kind: z.string(),
    os: z.string(),
    version: z.string(),
  })
);

const UpdateRowsSchema = z.array(
  z.object({
    arch: z.string(),
    channel: z.string(),
    count: z.number(),
    day: z.string(),
    from_version: z.string(),
    os: z.string(),
    to_version: z.string(),
  })
);

const SnapshotsSchema = z.array(
  z.object({
    asset: z.string(),
    day: z.string(),
    tag: z.string(),
    total: z.number(),
  })
);

interface Report {
  readonly updates: readonly z.infer<typeof UpdateRowsSchema>[number][];
  readonly clicks: readonly z.infer<typeof RowsSchema>[number][];
  readonly github: readonly {
    readonly day: string;
    readonly tag: string;
    readonly asset: string;
    readonly total: number;
    readonly added: number | null;
  }[];
  readonly note: string;
}

const json = (
  status: number,
  body: Report | { readonly error: string }
): Response =>
  Response.json(body, { headers: { "Cache-Control": "no-store" }, status });

const csv = (
  header: readonly string[],
  rows: readonly (readonly (string | number | null)[])[]
) =>
  new Response(
    `${[header, ...rows]
      .map((row) => row.map((cell) => String(cell ?? "")).join(","))
      .join("\n")}\n`,
    {
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "text/csv; charset=utf-8",
      },
    }
  );

type ClickRow = z.infer<typeof RowsSchema>[number];

type UpdateRow = z.infer<typeof UpdateRowsSchema>[number];

export interface DownloadStats {
  readonly clicks: readonly ClickRow[];
  readonly updates: readonly UpdateRow[];
  readonly github: Report["github"];
}

/**
 * The counters of the last `days` days: `clicks` is the website's own count;
 * `github` is the daily change of GitHub's download_count per asset (first
 * snapshot of an asset has `added: null`), which includes the app's
 * auto-updates. `updates` counts finished update downloads the app reported
 * (update-stats.ts). Shared by /api/downloads and the admin dashboard.
 */
export const loadDownloadStats = async (
  db: D1Database,
  days: number,
  now: Date
): Promise<DownloadStats> => {
  // One more day back, so the first day of the window has a previous snapshot.
  const from = dayOf(new Date(now.getTime() - days * 86_400_000));

  const clickRows = await db
    .prepare(
      `SELECT day, version, os, arch, kind, count FROM download_counts
     WHERE day >= ? ORDER BY day DESC, version DESC, os, arch, kind`
    )
    .bind(from)
    .all();

  const snapshotRows = await db
    .prepare(
      `SELECT day, tag, asset, total FROM release_asset_snapshots
     WHERE day >= ? ORDER BY asset, day`
    )
    .bind(from)
    .all();

  const updateRows = await db
    .prepare(
      `SELECT day, from_version, to_version, channel, os, arch, count FROM update_counts
     WHERE day >= ? ORDER BY day DESC, to_version DESC, from_version DESC, os, arch
     LIMIT 20000`
    )
    .bind(from)
    .all();

  const updates = UpdateRowsSchema.parse(updateRows.results).filter(
    (row) => row.day > from
  );

  const clicks = RowsSchema.parse(clickRows.results);
  const snapshots = SnapshotsSchema.parse(snapshotRows.results);

  const previous = new Map<string, number>();

  const github = snapshots
    .map((row) => {
      const key = `${row.tag}/${row.asset}`;
      const before = previous.get(key);

      previous.set(key, row.total);

      return {
        added: before === undefined ? null : row.total - before,
        asset: row.asset,
        day: row.day,
        tag: row.tag,
        total: row.total,
      };
    })
    .filter((row) => row.day > from)
    .toSorted(
      (a, b) => b.day.localeCompare(a.day) || a.asset.localeCompare(b.asset)
    );

  return {
    clicks: clicks.filter((row) => row.day > from),
    github,
    updates,
  };
};

/** GET /api/downloads?days=30&format=csv. Needs the inbox token. */
const report = async (
  url: URL,
  env: StatsEnv,
  now: Date
): Promise<Response> => {
  const days = Math.min(
    Math.max(Number(url.searchParams.get("days") ?? 30) || 30, 1),
    366
  );

  const {
    clicks: shown,
    github,
    updates,
  } = await loadDownloadStats(env.FEEDBACK_DB, days, now);

  if (url.searchParams.get("format") === "csv") {
    if (url.searchParams.get("source") === "updates") {
      return csv(
        ["day", "from", "to", "channel", "os", "arch", "count"],
        updates.map((r) => [
          r.day,
          r.from_version,
          r.to_version,
          r.channel,
          r.os,
          r.arch,
          r.count,
        ])
      );
    }

    return url.searchParams.get("source") === "github"
      ? csv(
          ["day", "tag", "asset", "total", "added"],
          github.map((r) => [r.day, r.tag, r.asset, r.total, r.added])
        )
      : csv(
          ["day", "version", "os", "arch", "kind", "count"],
          shown.map((r) => [r.day, r.version, r.os, r.arch, r.kind, r.count])
        );
  }

  return json(200, {
    clicks: shown,
    github,
    note: "clicks counts website downloads only; updates counts finished update downloads reported by the app; github.added includes both, plus direct links.",
    updates,
  });
};

/** The /api/downloads route, or null for any other address. */
export const handleDownloadStats = async (
  request: Request,
  env: StatsEnv,
  now: Date
): Promise<Response | null> => {
  const url = new URL(request.url);

  if (url.pathname !== "/api/downloads") {
    return null;
  }

  if (request.method !== "GET") {
    return json(405, { error: "Method not allowed." });
  }

  return (await authorized(request, env.FEEDBACK_INBOX_TOKEN))
    ? await report(url, env, now)
    : json(401, { error: "Unauthorized." });
};
