import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import type { FeedbackRow, Issue } from "./dashboard";
import {
  chartRows,
  colorOf,
  issueBadge,
  issueView,
  loadEndpoint,
  pullBadge,
  shortDay,
} from "./dashboard-view";

const pull = { merged: false, number: 5, state: "OPEN", title: "t", url: "u" };

const issue: Issue = {
  number: 151,
  pulls: [],
  state: "OPEN",
  stateReason: null,
  title: "Invented",
  url: "https://example.test/151",
};

const row = (linked: string | null): FeedbackRow => ({
  app_version: "0.7.1",
  channel: "stable",
  created_at: "2026-12-16T10:00:00.000Z",
  face: "good",
  id: "a",
  linked_issue: linked,
  notes: "invented",
  os: "mac",
  submission_id: "a",
  theme: null,
  triage_status: "new",
});

describe(chartRows, () => {
  it("flattens a series for the chart", () => {
    expect(
      chartRows({
        keys: ["mac"],
        rows: [{ label: "2026-12-16", values: { mac: 2 } }],
      })
    ).toStrictEqual([{ label: "2026-12-16", mac: 2 }]);
  });
});

describe(shortDay, () => {
  it("names the UTC day", () => {
    expect(shortDay("2026-12-16")).toBe("Dec 16");
  });
});

describe(colorOf, () => {
  it("keeps the faces' colours and cycles the rest", () => {
    expect(colorOf("good", 5)).toBe("#1b9e77");
    expect(colorOf("linux", 0)).toBe(colorOf("other", 5));
  });
});

describe(pullBadge, () => {
  it.each([
    [pull, "open"],
    [{ ...pull, state: "CLOSED" }, "closed"],
    [{ ...pull, merged: true, state: "MERGED" }, "merged"],
  ])("labels %j", (input, text) => {
    expect(pullBadge(input).text).toBe(text);
  });
});

describe(issueBadge, () => {
  it.each([
    [issue, "open"],
    [{ ...issue, state: "CLOSED", stateReason: "COMPLETED" }, "closed"],
    [{ ...issue, state: "CLOSED", stateReason: "NOT_PLANNED" }, "not planned"],
  ])("labels %j", (input, text) => {
    expect(issueBadge(input).text).toBe(text);
  });
});

describe(issueView, () => {
  it("has no issue when the row links none", () => {
    expect(issueView(row(null), {})).toStrictEqual({ kind: "none" });
  });

  it("knows only the number when GitHub could not be asked", () => {
    expect(issueView(row("inset-shelf/inset-shelf#151"), null)).toStrictEqual({
      kind: "unavailable",
      number: 151,
    });
  });

  it("finds the issue, also under the old owner", () => {
    expect(
      issueView(row("levinbaenninger/inset-shelf#151"), { "151": issue })
    ).toStrictEqual({ issue, kind: "found", number: 151 });
  });

  it("says missing when GitHub has no such issue", () => {
    expect(issueView(row("inset-shelf/inset-shelf#9"), {})).toStrictEqual({
      kind: "missing",
      number: 9,
    });
  });
});

const schema = z.object({ n: z.number() });

const reply =
  (body: string, status = 200): typeof fetch =>
  async () =>
    await Promise.resolve(new Response(body, { status }));

const down: typeof fetch = async () =>
  await Promise.reject(new Error("offline"));

describe(loadEndpoint, () => {
  const { signal } = new AbortController();

  it("returns the parsed data", async () => {
    const result = await loadEndpoint("/x", schema, signal, reply('{"n":1}'));

    expect(result).toStrictEqual({ data: { n: 1 }, status: "ok" });
  });

  it.each([401, 403])("treats %i as not signed in", async (status) => {
    const result = await loadEndpoint("/x", schema, signal, reply("", status));

    expect(result.status).toBe("unauthorized");
  });

  it("explains a missing Access setup", async () => {
    const result = await loadEndpoint("/x", schema, signal, reply("", 503));

    expect(result.status).toBe("error");
  });

  it("fails on an answer of the wrong shape, without echoing it", async () => {
    const result = await loadEndpoint(
      "/x",
      schema,
      signal,
      reply('{"n":"secret text"}')
    );

    expect(result).toStrictEqual({
      message: "Could not load this.",
      status: "error",
    });
  });

  it("fails when the network does", async () => {
    const result = await loadEndpoint("/x", schema, signal, down);

    expect(result.status).toBe("error");
  });
});
