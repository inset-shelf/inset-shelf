import { beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import type { Jwk } from "./access";
import { generatePair, publishedKey, signToken } from "./access-kit";
import { recordDownload } from "./download-stats";
import type { DashboardEnv } from "./snow-leopard";
import { handleDashboard, issuesQuery, lookupIssues } from "./snow-leopard";
import { sqliteD1 } from "./sqlite-d1";

const TEAM = "team.cloudflareaccess.com";
const AUD = "a".repeat(64);
const NOW = new Date("2026-12-16T10:00:00Z");
const SECONDS = NOW.getTime() / 1000;

type Fetch = typeof fetch;

const SeriesSchema = z.object({
  keys: z.array(z.string()),
  rows: z.array(
    z.object({ label: z.string(), values: z.record(z.string(), z.number()) })
  ),
});

const StatsSchema = z.object({
  days: z.number(),
  downloads: SeriesSchema,
  feedback: SeriesSchema,
  totals: z.object({
    downloads: z.number(),
    feedback: z.number(),
    updates: z.number(),
  }),
  updates: SeriesSchema,
});

const ReplySchema = z.object({
  githubError: z.string().nullable(),
  issues: z
    .record(z.string(), z.object({ pulls: z.array(z.looseObject({})) }))
    .nullable(),
  rows: z.array(
    z.object({ id: z.string(), linked_issue: z.string().nullable() })
  ),
});

interface Options {
  readonly headers?: Readonly<Record<string, string>>;
  readonly method?: string;
  readonly use?: Partial<DashboardEnv>;
  readonly fetch?: Fetch;
}

const noGitHub: Fetch = async () =>
  await Promise.reject(new Error("GitHub must not be called"));

type Json =
  | string
  | number
  | boolean
  | null
  | readonly Json[]
  | { readonly [key: string]: Json };

interface FakeGitHub {
  readonly fetch: Fetch;
  /** The GraphQL requests it was sent, as text. */
  readonly bodies: string[];
}

/** A GitHub that answers every call with `data`, and keeps what it was asked. */
const github = (data: Json, status = 200): FakeGitHub => {
  const bodies: string[] = [];

  return {
    bodies,
    fetch: async (url, init) => {
      bodies.push(await new Request(url, init).text());

      return Response.json(data, { status });
    },
  };
};

const issueNode = (number: number) => ({
  closedByPullRequestsReferences: {
    nodes: [
      {
        merged: true,
        number: 900 + number,
        state: "MERGED",
        title: "Invented fix",
        url: `https://github.com/inset-shelf/inset-shelf/pull/${900 + number}`,
      },
    ],
  },
  number,
  state: "CLOSED",
  stateReason: "COMPLETED",
  title: `Invented issue ${number}`,
  url: `https://github.com/inset-shelf/inset-shelf/issues/${number}`,
});

const timesOut: Fetch = async () =>
  await Promise.reject(new DOMException("slow", "TimeoutError"));

const mac = { arch: "arm64", kind: "installer", os: "mac" } as const;

describe("the admin dashboard", () => {
  let token = "";
  let jwk: Jwk;
  let db = sqliteD1();

  beforeAll(async () => {
    const pair = await generatePair();

    jwk = await publishedKey(pair, "k");
    token = await signToken(
      pair.privateKey,
      { aud: [AUD], exp: SECONDS + 600, iss: `https://${TEAM}` },
      "k"
    );
  });

  beforeEach(() => {
    db = sqliteD1();
  });

  const call = async (path: string, options: Options = {}): Promise<Response> =>
    (await handleDashboard(
      new Request(`https://inset-shelf.com${path}`, {
        headers: options.headers ?? { "Cf-Access-Jwt-Assertion": token },
        method: options.method ?? "GET",
      }),
      {
        ACCESS_AUD: AUD,
        ACCESS_TEAM_DOMAIN: TEAM,
        FEEDBACK_DB: db,
        GITHUB_TOKEN: "ghp_invented",
        ...options.use,
      },
      {
        access: {
          fetchKeys: async () => await Promise.resolve([jwk]),
          now: () => NOW,
        },
        fetch: options.fetch ?? noGitHub,
        now: () => NOW,
      }
    )) ?? new Response(null, { status: 500 });

  const addFeedback = (
    id: string,
    at: string,
    face: string | null,
    extra: { readonly submission?: string; readonly issue?: string } = {}
  ): void => {
    db.raw
      .prepare(
        `INSERT INTO feedback (id, submission_id, created_at, face, notes, app_version, os, channel, linked_issue)
         VALUES (?, ?, ?, ?, ?, '0.7.1', 'mac', 'stable', ?)`
      )
      .run(
        id,
        extra.submission ?? id,
        at,
        face,
        `invented note ${id}`,
        extra.issue ?? null
      );
  };

  const stats = async (path = "/api/snow-leopard/stats") => {
    const reply = await call(path);

    return StatsSchema.parse(await reply.json());
  };

  const feedback = async (options: Options = {}) => {
    const reply = await call("/api/snow-leopard/feedback", options);

    return ReplySchema.parse(await reply.json());
  };

  describe("access", () => {
    it.each(["/api/snow-leopard/stats", "/api/snow-leopard/feedback"])(
      "refuses %s without a token",
      async (path) => {
        const reply = await call(path, { headers: {} });

        expect(reply.status).toBe(401);
      }
    );

    it("refuses everything when Access is not configured", async () => {
      const reply = await call("/api/snow-leopard/stats", {
        use: { ACCESS_AUD: undefined },
      });

      expect(reply.status).toBe(503);
    });

    it("ignores other addresses", async () => {
      const reply = await handleDashboard(
        new Request("https://inset-shelf.com/api/downloads"),
        { FEEDBACK_DB: db },
        {
          access: {
            fetchKeys: async () => await Promise.resolve([]),
            now: () => NOW,
          },
          fetch: noGitHub,
          now: () => NOW,
        }
      );

      expect(reply).toBeNull();
    });

    it("answers 404 for an unknown path below it, but only after the check", async () => {
      const signedIn = await call("/api/snow-leopard/nope");
      const anonymous = await call("/api/snow-leopard/nope", { headers: {} });

      expect([signedIn.status, anonymous.status]).toStrictEqual([404, 401]);
    });

    it("only reads", async () => {
      const reply = await call("/api/snow-leopard/stats", { method: "POST" });

      expect(reply.status).toBe(405);
    });
  });

  describe("GET /api/snow-leopard/stats", () => {
    it.each(["1", "14", "abc", "30.5", ""])("rejects days=%j", async (days) => {
      const reply = await call(`/api/snow-leopard/stats?days=${days}`);

      expect(reply.status).toBe(400);
    });

    it("defaults to 30 days, with zeros for every quiet day", async () => {
      const body = await stats();

      expect(body.days).toBe(30);
      expect(body.downloads.rows).toHaveLength(30);
      expect(body.downloads.rows.at(-1)?.label).toBe("2026-12-16");
      expect(body.totals).toStrictEqual({
        downloads: 0,
        feedback: 0,
        updates: 0,
      });
    });

    it("counts downloads by OS per day and updates by channel", async () => {
      await recordDownload(db, mac, "v0.7.1", new Date("2026-12-15T09:00:00Z"));
      await recordDownload(db, mac, "v0.7.1", new Date("2026-12-15T11:00:00Z"));
      await recordDownload(
        db,
        { arch: "x64", kind: "installer", os: "win" },
        "v0.7.1",
        NOW
      );
      await recordDownload(db, mac, "v0.7.0", new Date("2026-10-01T09:00:00Z"));

      db.raw
        .prepare(
          "INSERT INTO update_counts (day, from_version, to_version, channel, os, arch, count) VALUES ('2026-12-16', '0.7.0', '0.7.1', 'stable', 'mac', 'arm64', 4)"
        )
        .run();

      const body = await stats("/api/snow-leopard/stats?days=7");

      const yesterday = body.downloads.rows.find(
        (row) => row.label === "2026-12-15"
      );

      expect(body.downloads.keys).toStrictEqual(["mac", "win"]);
      expect(body.downloads.rows).toHaveLength(7);
      expect(yesterday?.values).toStrictEqual({ mac: 2, win: 0 });
      expect(body.updates.rows.at(-1)?.values).toStrictEqual({ stable: 4 });
      expect(body.totals).toStrictEqual({
        downloads: 3,
        feedback: 0,
        updates: 4,
      });
    });

    it("counts a face once per submission, per week", async () => {
      // Monday 14 December 2026 starts the week of every entry below.
      addFeedback("a", "2026-12-14T08:00:00.000Z", "good", {
        submission: "s1",
      });
      addFeedback("b", "2026-12-14T08:00:00.000Z", "good", {
        submission: "s1",
      });
      addFeedback("c", "2026-12-15T08:00:00.000Z", "bad");
      addFeedback("d", "2026-12-15T09:00:00.000Z", null);

      const body = await stats("/api/snow-leopard/stats?days=7");
      const week = body.feedback.rows.find((row) => row.label === "2026-12-14");

      expect(body.totals.feedback).toBe(3);
      expect(week?.values).toStrictEqual({ bad: 1, good: 1, okay: 0 });
    });
  });

  describe("GET /api/snow-leopard/feedback", () => {
    it("returns the rows newest first, within the period", async () => {
      addFeedback("old", "2026-09-01T08:00:00.000Z", "good");
      addFeedback("one", "2026-12-10T08:00:00.000Z", "good");
      addFeedback("two", "2026-12-11T08:00:00.000Z", "bad");

      const body = await feedback();

      expect(body.rows.map((row) => row.id)).toStrictEqual(["two", "one"]);
      expect(body.issues).toStrictEqual({});
      expect(body.githubError).toBeNull();
    });

    it("caps the rows at 500", async () => {
      for (let index = 0; index < 505; index += 1) {
        addFeedback(`r${index}`, "2026-12-15T08:00:00.000Z", "okay");
      }

      const body = await feedback();

      expect(body.rows).toHaveLength(500);
    });

    it("asks GitHub once for every distinct issue, old owner included", async () => {
      addFeedback("a", "2026-12-14T08:00:00.000Z", "good", {
        issue: "inset-shelf/inset-shelf#151",
      });
      addFeedback("b", "2026-12-14T09:00:00.000Z", "good", {
        issue: "levinbaenninger/inset-shelf#151",
      });
      addFeedback("c", "2026-12-14T10:00:00.000Z", "good", {
        issue: "levinbaenninger/inset-shelf#7",
      });
      addFeedback("d", "2026-12-14T11:00:00.000Z", "good", {
        issue: "someone/else#9",
      });

      const asked = github({
        data: { repository: { i151: issueNode(151), i7: issueNode(7) } },
      });

      const body = await feedback({ fetch: asked.fetch });

      expect(asked.bodies).toHaveLength(1);
      expect(asked.bodies[0]).toContain("i7: issue(number: 7)");
      expect(asked.bodies[0]).toContain("i151: issue(number: 151)");
      expect(asked.bodies[0]).not.toContain("i9:");
      expect(Object.keys(body.issues ?? {}).toSorted()).toStrictEqual([
        "151",
        "7",
      ]);
    });

    it("returns each issue's pull requests", async () => {
      addFeedback("a", "2026-12-14T08:00:00.000Z", "good", {
        issue: "inset-shelf/inset-shelf#151",
      });

      const asked = github({ data: { repository: { i151: issueNode(151) } } });
      const body = await feedback({ fetch: asked.fetch });

      expect(body.issues?.["151"]?.pulls).toHaveLength(1);
    });

    it("skips GitHub when no row links an issue", async () => {
      addFeedback("a", "2026-12-14T08:00:00.000Z", "good");

      const body = await feedback();

      expect(body.issues).toStrictEqual({});
    });

    describe("when GitHub is not available", () => {
      beforeEach(() => {
        addFeedback("a", "2026-12-14T08:00:00.000Z", "good", {
          issue: "inset-shelf/inset-shelf#151",
        });
      });

      it.each([
        ["there is no token", { use: { GITHUB_TOKEN: undefined } }],
        [
          "GitHub answers an error",
          { fetch: github({ message: "Bad credentials" }, 401).fetch },
        ],
        [
          "GitHub's answer has errors and no data",
          {
            fetch: github({ data: null, errors: [{ message: "Rate limited" }] })
              .fetch,
          },
        ],
        ["the request fails", { fetch: noGitHub }],
        [
          "the answer is not what we expect",
          {
            fetch: github({ data: { repository: { i151: { number: "x" } } } })
              .fetch,
          },
        ],
      ])("still returns the rows when %s", async (_name, options) => {
        const body = await feedback(options);

        expect(body.rows).toHaveLength(1);
        expect(body.issues).toBeNull();
        expect(body.githubError).toBeTruthy();
      });
    });
  });

  describe(lookupIssues, () => {
    it("sends the token and a User-Agent, and leaves out issues GitHub doesn't know", async () => {
      const seen: Headers[] = [];

      const fetchImpl: Fetch = async (_url, init) => {
        seen.push(new Headers(init?.headers));

        return await Promise.resolve(
          Response.json({ data: { repository: { i1: null } } })
        );
      };

      const result = await lookupIssues([1], "ghp_invented", fetchImpl);

      expect(result).toStrictEqual({ error: null, issues: {} });
      expect(seen[0]?.get("Authorization")).toBe("Bearer ghp_invented");
      expect(seen[0]?.get("User-Agent")).toBeTruthy();
    });

    it("reports a timeout in words", async () => {
      const result = await lookupIssues([1], "ghp_invented", timesOut);

      expect(result.issues).toBeNull();
      expect(result.error).toMatch(/too long/u);
    });
  });

  describe(issuesQuery, () => {
    it("aliases each issue", () => {
      const query = issuesQuery([3, 12]);

      expect(query).toContain("i3: issue(number: 3)");
      expect(query).toContain("i12: issue(number: 12)");
    });
  });
});
