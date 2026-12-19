// The site's Worker. Cloudflare serves the static export (out/) by itself and
// runs this script first only for /api/feedback, /api/downloads, /api/update-count,
// /api/snow-leopard (the admin dashboard, behind Cloudflare Access) and /download
// and below (run_worker_first in wrangler.jsonc); anything else that reaches it
// goes to the static assets. A daily cron snapshots GitHub's download counts.
import { cachedAccessKeys } from "./access";
import type { D1Database, Fetcher } from "./d1";
import { handleDownload, latestTagFromGitHub } from "./download";
import {
  handleDownloadStats,
  recordDownload,
  snapshotReleases,
} from "./download-stats";
import { handleFeedback, verifyWithCloudflare } from "./feedback";
import { handleDashboard } from "./snow-leopard";
import { handleUpdateCount } from "./update-stats";

interface Env {
  readonly ASSETS: Fetcher;
  readonly FEEDBACK_DB: D1Database;
  readonly TURNSTILE_SECRET_KEY?: string;
  readonly FEEDBACK_INBOX_TOKEN?: string;
  readonly GITHUB_TOKEN?: string;
  readonly ACCESS_TEAM_DOMAIN?: string;
  readonly ACCESS_AUD?: string;
}

interface CronEvent {
  readonly cron: string;
}

interface Context {
  readonly waitUntil: (work: Promise<unknown>) => void;
}

const TAG_TTL_MS = 5 * 60 * 1000;

// The newest tag, kept for a few minutes per Worker instance so that a click
// doesn't wait for GitHub. A failed lookup isn't kept.
let cached: { readonly tag: string; readonly at: number } | null = null;

const latestTag = async (): Promise<string | null> => {
  if (cached !== null && Date.now() - cached.at < TAG_TTL_MS) {
    return cached.tag;
  }

  const tag = await latestTagFromGitHub();

  cached = tag === null ? null : { at: Date.now(), tag };

  return tag;
};

const worker = {
  fetch: async (request: Request, env: Env, ctx: Context): Promise<Response> =>
    (await handleDownload(request, {
      latestTag,
      record: async (count, tag) => {
        await recordDownload(env.FEEDBACK_DB, count, tag, new Date());
      },
      waitUntil: (work) => {
        ctx.waitUntil(work);
      },
    })) ??
    (await handleDownloadStats(request, env, new Date())) ??
    (await handleUpdateCount(request, env, new Date())) ??
    (await handleDashboard(request, env, {
      access: {
        fetchKeys: async (domain, refresh) =>
          await cachedAccessKeys(domain, refresh, Date.now()),
        now: () => new Date(),
      },
      fetch,
      now: () => new Date(),
    })) ??
    (await handleFeedback(request, env, {
      newId: () => crypto.randomUUID(),
      now: () => new Date(),
      verifyTurnstile: verifyWithCloudflare,
    })) ??
    (await env.ASSETS.fetch(request)),

  scheduled: async (
    _event: CronEvent,
    env: Env,
    ctx: Context
  ): Promise<void> => {
    ctx.waitUntil(
      snapshotReleases(env.FEEDBACK_DB, new Date(), fetch, env.GITHUB_TOKEN)
    );
    await Promise.resolve();
  },
};

export default worker;
