// The site's Worker. Cloudflare serves the static export (out/) by itself and
// runs this script first only for /api/feedback and /download and below
// (run_worker_first in wrangler.jsonc); anything else that reaches it goes to
// the static assets.
import type { D1Database, Fetcher } from "./d1";
import { handleDownload, latestTagFromGitHub } from "./download";
import { handleFeedback, verifyWithCloudflare } from "./feedback";

interface Env {
  readonly ASSETS: Fetcher;
  readonly FEEDBACK_DB: D1Database;
  readonly TURNSTILE_SECRET_KEY?: string;
  readonly FEEDBACK_INBOX_TOKEN?: string;
}

const worker = {
  fetch: async (request: Request, env: Env): Promise<Response> =>
    (await handleDownload(request, { latestTag: latestTagFromGitHub })) ??
    (await handleFeedback(request, env, {
      newId: () => crypto.randomUUID(),
      now: () => new Date(),
      verifyTurnstile: verifyWithCloudflare,
    })) ??
    (await env.ASSETS.fetch(request)),
};

export default worker;
