// What the admin dashboard page shows, worked out from the endpoints' answers:
// labels, colours and which badge a row gets. Pure, so the page only draws.
import type { z } from "zod";

import type { FeedbackRow, Issue, PullRequest, Series } from "./dashboard";
import { issueNumber, pullState } from "./dashboard";

export const REPO_URL = "https://github.com/inset-shelf/inset-shelf";

/** A series as the flat rows Recharts draws: `{ label, mac: 3, win: 1 }`. */
export const chartRows = (
  series: Series
): readonly Record<string, number | string>[] =>
  series.rows.map((row) => ({ label: row.label, ...row.values }));

/** `2026-12-16` as "Dec 16", in UTC like the data. */
export const shortDay = (day: string): string =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

/** A feedback timestamp as "Dec 16, 10:42", in the viewer's time zone. */
export const stamp = (iso: string): string =>
  new Date(iso).toLocaleString("en-US", {
    day: "numeric",
    hour: "2-digit",
    hour12: false,
    minute: "2-digit",
    month: "short",
  });

// Colours picked to stay apart in light and dark, and for the common
// colour-blindness types: blue, amber, teal, violet, rose.
const PALETTE = [
  "#0069a8",
  "#d98a00",
  "#1b9e77",
  "#7b61c4",
  "#d6456b",
] as const;

const KNOWN = new Map([
  ["bad", "#d6456b"],
  ["good", "#1b9e77"],
  ["nightly", "#7b61c4"],
  ["okay", "#d98a00"],
  ["stable", "#0069a8"],
]);

/** A series' colour: fixed for the names we know, otherwise by its place in the list. */
export const colorOf = (key: string, index: number): string =>
  KNOWN.get(key) ?? PALETTE[index % PALETTE.length] ?? PALETTE[0];

const NAMES = new Map([
  ["bad", "Not great"],
  ["good", "Good"],
  ["mac", "macOS"],
  ["nightly", "Nightly"],
  ["okay", "Okay"],
  ["stable", "Stable"],
  ["win", "Windows"],
]);

export const labelOf = (key: string): string => NAMES.get(key) ?? key;

export type Tone = "green" | "violet" | "red" | "gray";

export interface Badge {
  readonly text: string;
  readonly tone: Tone;
}

export const pullBadge = (pull: PullRequest): Badge => {
  const state = pullState(pull);

  if (state === "merged") {
    return { text: "merged", tone: "violet" };
  }

  return state === "open"
    ? { text: "open", tone: "green" }
    : { text: "closed", tone: "red" };
};

export const issueBadge = (issue: Issue): Badge => {
  if (issue.state.toUpperCase() === "OPEN") {
    return { text: "open", tone: "green" };
  }

  return issue.stateReason?.toUpperCase() === "NOT_PLANNED"
    ? { text: "not planned", tone: "gray" }
    : { text: "closed", tone: "violet" };
};

export type IssueView =
  | { readonly kind: "none" }
  /** GitHub could not be asked, so only the number is known. */
  | { readonly kind: "unavailable"; readonly number: number }
  /** GitHub answered but has no such issue. */
  | { readonly kind: "missing"; readonly number: number }
  | { readonly kind: "found"; readonly number: number; readonly issue: Issue };

/** What a row's issue and PR cells show. */
export const issueView = (
  row: FeedbackRow,
  issues: Readonly<Record<string, Issue>> | null
): IssueView => {
  const number = issueNumber(row.linked_issue);

  if (number === null) {
    return { kind: "none" };
  }

  if (issues === null) {
    return { kind: "unavailable", number };
  }

  const issue = issues[String(number)];

  return issue === undefined
    ? { kind: "missing", number }
    : { issue, kind: "found", number };
};

export const issueUrl = (number: number): string =>
  `${REPO_URL}/issues/${number}`;

/** The outcome of loading one endpoint. */
export type Load<T> =
  | { readonly status: "loading" }
  | { readonly status: "ok"; readonly data: T }
  | { readonly status: "unauthorized" }
  | { readonly status: "error"; readonly message: string };

/**
 * Reads one endpoint and checks the answer against `schema`. 401 and 403 mean
 * "not signed in through Access", everything else that fails is a plain error.
 * Never throws, and never includes the response body in the message.
 */
export const loadEndpoint = async <T>(
  path: string,
  schema: z.ZodType<T>,
  signal: AbortSignal,
  fetchImpl: typeof fetch = fetch
): Promise<Load<T>> => {
  try {
    const reply = await fetchImpl(path, { signal });

    if (reply.status === 401 || reply.status === 403) {
      return { status: "unauthorized" };
    }

    if (!reply.ok) {
      return {
        message:
          reply.status === 503
            ? "Cloudflare Access is not set up on the Worker yet."
            : `The server answered ${reply.status}.`,
        status: "error",
      };
    }

    return { data: schema.parse(await reply.json()), status: "ok" };
  } catch {
    return { message: "Could not load this.", status: "error" };
  }
};
