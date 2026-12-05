import { beforeEach, describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import type { FeedbackDeps, FeedbackEnv } from "./feedback";
import { handleFeedback } from "./feedback";
import { sqliteD1 } from "./sqlite-d1";

const TOKEN = "t".repeat(40);

const AUTH = { Authorization: `Bearer ${TOKEN}` };

const ReplySchema = z.object({
  entries: z
    .array(
      z.object({
        codes: z.array(z.string()),
        id: z.string(),
        notes: z.string(),
      })
    )
    .optional(),
  error: z.string().optional(),
  id: z.string().optional(),
  next: z.number().nullable().optional(),
  updated: z.number().optional(),
});

/** A JSON body: strings, lists of strings, or lists of string records. */
type Fields = Readonly<
  Record<
    string,
    string | readonly string[] | readonly Readonly<Record<string, string>>[]
  >
>;

const post = (
  path: string,
  body: Fields,
  headers: Readonly<Record<string, string>> = {}
) =>
  new Request(`https://inset.test${path}`, {
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", ...headers },
    method: "POST",
  });

const get = (path: string, token: string | null = TOKEN) =>
  new Request(`https://inset.test${path}`, {
    headers: token === null ? {} : { Authorization: `Bearer ${token}` },
  });

describe(handleFeedback, () => {
  let db = sqliteD1();
  let env: FeedbackEnv = { FEEDBACK_DB: db };
  let ids = 0;

  const deps: FeedbackDeps = {
    newId: () => {
      ids += 1;

      return `id-${ids}`;
    },
    now: () => new Date("2026-12-05T12:00:00.000Z"),
    verifyTurnstile: async (token) =>
      await Promise.resolve(token === "good-token"),
  };

  /** Rows as plain objects: node:sqlite gives them no prototype. */
  const rows = (query: string) =>
    db.raw
      .prepare(query)
      .all()
      .map((row) => ({ ...row }));

  const call = async (request: Request) => {
    const response = await handleFeedback(request, env, deps);

    if (response === null) {
      throw new Error("not a feedback route");
    }

    const body: unknown = await response.json();

    return { body: ReplySchema.parse(body), status: response.status };
  };

  const send = async (fields: Fields) =>
    await call(post("/api/feedback", { turnstile: "good-token", ...fields }));

  const statusOf = async (request: Request) => {
    const { status } = await call(request);

    return status;
  };

  beforeEach(() => {
    db = sqliteD1();
    env = {
      FEEDBACK_DB: db,
      FEEDBACK_INBOX_TOKEN: TOKEN,
      TURNSTILE_SECRET_KEY: "secret",
    };
    ids = 0;
  });

  describe("submitting feedback", () => {
    it("stores a submission with the app's details", async () => {
      const result = await send({
        channel: "nightly",
        codes: ["fb-7k3q", "nope", "FB-7K3Q"],
        face: "bad",
        notes: "  Quick Capture opens slowly  ",
        os: "macOS 15.2",
        version: "0.5.0-nightly.20261205.1",
      });

      expect(result).toStrictEqual({ body: { id: "id-1" }, status: 201 });
      expect(rows("SELECT * FROM feedback")).toStrictEqual([
        {
          app_version: "0.5.0-nightly.20261205.1",
          channel: "nightly",
          codes: '["FB-7K3Q"]',
          created_at: "2026-12-05T12:00:00.000Z",
          face: "bad",
          id: "id-1",
          linked_issue: null,
          notes: "Quick Capture opens slowly",
          os: "macOS 15.2",
          seq: 1,
          theme: null,
          triage_status: "new",
          triaged_at: null,
        },
      ]);
    });

    it("takes a face alone", async () => {
      const { status } = await send({ face: "good" });

      expect(status).toBe(201);
    });

    it("needs a face or some text", async () => {
      await expect(send({ notes: "   " })).resolves.toStrictEqual({
        body: { error: "Pick a face or write a few words." },
        status: 400,
      });
    });

    it("refuses notes that are too long", async () => {
      const { status } = await send({ notes: "a".repeat(8001) });

      expect(status).toBe(400);
    });

    it("drops details that don't look like the app's", async () => {
      await send({
        channel: "beta",
        notes: "hi",
        os: "<script>",
        version: "1 0",
      });

      expect(
        rows("SELECT app_version, os, channel FROM feedback")
      ).toStrictEqual([{ app_version: null, channel: null, os: null }]);
    });

    it("refuses a failed or missing bot check", async () => {
      await expect(
        statusOf(post("/api/feedback", { notes: "hi", turnstile: "bad" }))
      ).resolves.toBe(403);
      await expect(
        statusOf(post("/api/feedback", { notes: "hi" }))
      ).resolves.toBe(403);
      expect(rows("SELECT id FROM feedback")).toStrictEqual([]);
    });

    it("says so when Turnstile isn't set up", async () => {
      env = { FEEDBACK_DB: db };

      const { status } = await send({ notes: "hi" });

      expect(status).toBe(503);
    });

    it("only takes JSON", async () => {
      const request = new Request("https://inset.test/api/feedback", {
        body: "notes=hi",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        method: "POST",
      });

      await expect(statusOf(request)).resolves.toBe(415);
    });
  });

  describe("reading the inbox", () => {
    beforeEach(async () => {
      await send({ codes: ["FB-AAAA"], notes: "one" });
      await send({ notes: "two" });
      await send({ notes: "three" });
    });

    it("needs the inbox token", async () => {
      await expect(statusOf(get("/api/feedback", null))).resolves.toBe(401);
      await expect(statusOf(get("/api/feedback", "wrong"))).resolves.toBe(401);
    });

    it("refuses every request when no token is set", async () => {
      env = { FEEDBACK_DB: db };

      await expect(statusOf(get("/api/feedback", ""))).resolves.toBe(401);
    });

    it("pages through entries oldest first", async () => {
      const first = await call(get("/api/feedback?limit=2"));

      expect(first.status).toBe(200);
      expect(
        first.body.entries?.map(({ codes, notes }) => ({ codes, notes }))
      ).toStrictEqual([
        { codes: ["FB-AAAA"], notes: "one" },
        { codes: [], notes: "two" },
      ]);
      expect(first.body.next).toBe(2);

      const second = await call(get("/api/feedback?after=2&limit=2"));

      expect(second.body.entries?.map(({ notes }) => notes)).toStrictEqual([
        "three",
      ]);
      expect(second.body.next).toBeNull();
    });

    it("records triage and filters by it", async () => {
      const triaged = await call(
        post(
          "/api/feedback/triage",
          {
            entries: [
              { id: "id-1", status: "digested", theme: "Slow capture" },
              { id: "id-2", status: "noise" },
            ],
          },
          AUTH
        )
      );

      expect(triaged).toStrictEqual({ body: { updated: 2 }, status: 200 });

      await call(
        post(
          "/api/feedback/triage",
          {
            entries: [
              {
                id: "id-1",
                issue: "levinbaenninger/inset-shelf#200",
                status: "linked",
              },
            ],
          },
          AUTH
        )
      );

      expect(
        rows(
          "SELECT id, triage_status, theme, linked_issue FROM feedback ORDER BY seq"
        )
      ).toStrictEqual([
        {
          id: "id-1",
          linked_issue: "levinbaenninger/inset-shelf#200",
          theme: "Slow capture",
          triage_status: "linked",
        },
        {
          id: "id-2",
          linked_issue: null,
          theme: null,
          triage_status: "noise",
        },
        { id: "id-3", linked_issue: null, theme: null, triage_status: "new" },
      ]);

      const fresh = await call(get("/api/feedback?status=new"));

      expect(fresh.body.entries?.map(({ id }) => id)).toStrictEqual(["id-3"]);
    });

    it("refuses a triage update in the wrong shape or without the token", async () => {
      await expect(
        statusOf(
          post(
            "/api/feedback/triage",
            { entries: [{ id: "id-1", status: "done" }] },
            AUTH
          )
        )
      ).resolves.toBe(400);
      await expect(
        statusOf(
          post(
            "/api/feedback/triage",
            { entries: [{ id: "id-1", issue: "#1", status: "linked" }] },
            AUTH
          )
        )
      ).resolves.toBe(400);
      await expect(
        statusOf(
          post("/api/feedback/triage", {
            entries: [{ id: "id-1", status: "noise" }],
          })
        )
      ).resolves.toBe(401);
    });
  });

  it("leaves other addresses to the static site", async () => {
    await expect(
      handleFeedback(new Request("https://inset.test/docs"), env, deps)
    ).resolves.toBeNull();
  });
});
