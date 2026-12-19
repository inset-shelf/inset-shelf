// The admin dashboard's two read-only endpoints, behind Cloudflare Access
// (access.ts). D1 supplies the counters and the feedback rows, which hold only
// an issue number; the issue's state and its pull requests are read live from
// GitHub on every call, so nothing from GitHub is ever written to D1.
import { z } from "zod";

import {
  FeedbackRowSchema,
  feedbackSeries,
  issueNumber,
  lastDays,
  parsePeriod,
  seriesOf,
  sumOf,
} from "../lib/dashboard";
import type { FeedbackReply, Issue, Stats } from "../lib/dashboard";
import { FACES } from "../lib/feedback";
import type { AccessDeps, AccessEnv } from "./access";
import { requireAccess } from "./access";
import type { D1Database } from "./d1";
import { dayOf, loadDownloadStats } from "./download-stats";

export interface DashboardEnv extends AccessEnv {
  readonly FEEDBACK_DB: D1Database;
  readonly GITHUB_TOKEN?: string;
}

export interface DashboardDeps {
  readonly access: AccessDeps;
  readonly fetch: typeof fetch;
  readonly now: () => Date;
}

const REPO = { name: "inset-shelf", owner: "inset-shelf" } as const;

const GITHUB_TIMEOUT_MS = 5000;

/** The most feedback rows one call returns. */
const ROW_CAP = 500;

type Body = Stats | FeedbackReply | { readonly error: string };

const json = (status: number, body: Body): Response =>
  Response.json(body, { headers: { "Cache-Control": "no-store" }, status });

const PullNodeSchema = z.object({
  merged: z.boolean(),
  number: z.number(),
  state: z.string(),
  title: z.string(),
  url: z.string(),
});

const IssueNodeSchema = z.object({
  closedByPullRequestsReferences: z.object({
    nodes: z.array(PullNodeSchema.nullable()),
  }),
  number: z.number(),
  state: z.string(),
  stateReason: z.string().nullable(),
  title: z.string(),
  url: z.string(),
});

const GraphQlSchema = z.object({
  data: z
    .object({
      repository: z.record(z.string(), IssueNodeSchema.nullable()).nullable(),
    })
    .nullable()
    .optional(),
  errors: z.array(z.object({ message: z.string() })).optional(),
});

/** One query for all the issues, each under its own alias (`i151: issue(number: 151) {…}`). */
export const issuesQuery = (numbers: readonly number[]): string => {
  const fields = numbers
    .map(
      (number) =>
        `i${number}: issue(number: ${number}) { number title url state stateReason closedByPullRequestsReferences(first: 10, includeClosedPrs: true) { nodes { number title url state merged } } }`
    )
    .join(" ");

  return `query { repository(owner: "${REPO.owner}", name: "${REPO.name}") { ${fields} } }`;
};

const toIssue = (node: z.infer<typeof IssueNodeSchema>): Issue => ({
  number: node.number,
  pulls: node.closedByPullRequestsReferences.nodes.flatMap((pull) =>
    pull === null ? [] : [pull]
  ),
  state: node.state,
  stateReason: node.stateReason,
  title: node.title,
  url: node.url,
});

export type IssueLookup =
  | { readonly issues: Record<string, Issue>; readonly error: null }
  | { readonly issues: null; readonly error: string };

/**
 * The live state of `numbers` in one GraphQL request. Never throws: a missing
 * token, a slow or failing GitHub gives `issues: null` and a message, so the
 * dashboard still shows the feedback rows.
 */
export const lookupIssues = async (
  numbers: readonly number[],
  token: string | undefined,
  fetchImpl: typeof fetch
): Promise<IssueLookup> => {
  if (numbers.length === 0) {
    return { error: null, issues: {} };
  }

  if (token === undefined || token === "") {
    return { error: "GITHUB_TOKEN is not set.", issues: null };
  }

  try {
    const reply = await fetchImpl("https://api.github.com/graphql", {
      body: JSON.stringify({ query: issuesQuery(numbers) }),
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "User-Agent": "inset-shelf-admin-dashboard",
      },
      method: "POST",
      signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
    });

    if (!reply.ok) {
      return { error: `GitHub answered ${reply.status}.`, issues: null };
    }

    const parsed = GraphQlSchema.parse(await reply.json());
    const repository = parsed.data?.repository;

    if (repository === null || repository === undefined) {
      return {
        error: parsed.errors?.[0]?.message ?? "GitHub returned no data.",
        issues: null,
      };
    }

    return {
      error: null,
      issues: Object.fromEntries(
        Object.values(repository).flatMap((node) =>
          node === null ? [] : [[String(node.number), toIssue(node)]]
        )
      ),
    };
  } catch (error) {
    // The message of a network or parse error never holds feedback text.
    return {
      error:
        error instanceof Error && error.name === "TimeoutError"
          ? "GitHub took too long to answer."
          : "GitHub could not be reached.",
      issues: null,
    };
  }
};

const StampsSchema = z.array(
  z.object({
    created_at: z.string(),
    face: z.enum(FACES).nullable(),
    id: z.string(),
    submission_id: z.string().nullable(),
  })
);

const stats = async (
  db: D1Database,
  days: number,
  now: Date
): Promise<Stats> => {
  const axis = lastDays(now, days);
  const [first = dayOf(now)] = axis;
  const { clicks, updates } = await loadDownloadStats(db, days, now);

  const stampRows = await db
    .prepare(
      `SELECT id, created_at, face, submission_id FROM feedback WHERE created_at >= ?`
    )
    .bind(first)
    .all();

  const stamps = StampsSchema.parse(stampRows.results);

  const downloadCounts = clicks.map((row) => ({
    count: row.count,
    day: row.day,
    key: row.os,
  }));

  const updateCounts = updates.map((row) => ({
    count: row.count,
    day: row.day,
    key: row.channel,
  }));

  const feedback = feedbackSeries(stamps, axis);

  return {
    days,
    downloads: seriesOf(downloadCounts, axis),
    feedback: feedback.series,
    totals: {
      downloads: sumOf(downloadCounts),
      feedback: feedback.submissions,
      updates: sumOf(updateCounts),
    },
    updates: seriesOf(updateCounts, axis),
  };
};

const feedback = async (
  env: DashboardEnv,
  days: number,
  deps: DashboardDeps
): Promise<Response> => {
  const [first = dayOf(deps.now())] = lastDays(deps.now(), days);

  const result = await env.FEEDBACK_DB.prepare(
    `SELECT id, submission_id, created_at, face, notes, app_version, os, channel, triage_status, theme, linked_issue
     FROM feedback WHERE created_at >= ? ORDER BY seq DESC LIMIT ${ROW_CAP}`
  )
    .bind(first)
    .all();

  const rows = FeedbackRowSchema.array().parse(result.results);

  const linked = rows.flatMap((row) => {
    const number = issueNumber(row.linked_issue);

    return number === null ? [] : [number];
  });

  const numbers = [...new Set(linked)].toSorted((a, b) => a - b);

  const lookup = await lookupIssues(numbers, env.GITHUB_TOKEN, deps.fetch);

  return json(200, {
    githubError: lookup.error,
    issues: lookup.issues,
    rows,
  });
};

/** The /api/snow-leopard/* routes, or null for any other address. */
export const handleDashboard = async (
  request: Request,
  env: DashboardEnv,
  deps: DashboardDeps
): Promise<Response | null> => {
  const url = new URL(request.url);

  if (
    url.pathname !== "/api/snow-leopard" &&
    !url.pathname.startsWith("/api/snow-leopard/")
  ) {
    return null;
  }

  const refused = await requireAccess(request, env, deps.access);

  if (refused !== null) {
    return refused;
  }

  if (request.method !== "GET") {
    return json(405, { error: "Method not allowed." });
  }

  const days = parsePeriod(url.searchParams.get("days"));

  if (days === null) {
    return json(400, { error: "days must be 7, 30 or 90." });
  }

  switch (url.pathname) {
    case "/api/snow-leopard/stats": {
      return json(200, await stats(env.FEEDBACK_DB, days, deps.now()));
    }

    case "/api/snow-leopard/feedback": {
      return await feedback(env, days, deps);
    }

    default: {
      return json(404, { error: "Not found." });
    }
  }
};
