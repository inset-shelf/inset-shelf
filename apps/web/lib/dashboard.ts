// The admin dashboard's data shaping: pure functions that turn D1 rows into the
// continuous series the charts draw, and parse what the two endpoints return.
// Shared by the Worker (which builds the numbers) and the page (which only draws).
import { z } from "zod";

import { FACES } from "./feedback";
import type { Face } from "./feedback";

export const PERIODS = [7, 30, 90] as const;

export type Period = (typeof PERIODS)[number];

export const DEFAULT_PERIOD: Period = 30;

/** The period named by `?days=`: the default when absent, null when not 7, 30 or 90. */
export const parsePeriod = (value: string | null): Period | null => {
  if (value === null) {
    return DEFAULT_PERIOD;
  }

  return PERIODS.find((period) => String(period) === value) ?? null;
};

const DAY_MS = 86_400_000;

const dayOf = (date: Date): string => date.toISOString().slice(0, 10);

/** The last `count` UTC days ending today, oldest first: `2026-12-14`, … */
export const lastDays = (now: Date, count: number): string[] =>
  Array.from({ length: count }, (_, index) =>
    dayOf(new Date(now.getTime() - (count - 1 - index) * DAY_MS))
  );

/** The Monday (UTC) of the week a day falls in, as a day. */
export const weekOf = (day: string): string => {
  const date = new Date(`${day}T00:00:00Z`);

  // getUTCDay: Sunday is 0, so Monday-first needs the six-day step back.
  const back = (date.getUTCDay() + 6) % 7;

  return dayOf(new Date(date.getTime() - back * DAY_MS));
};

/** Every Monday from the week of the first day to the week of the last, so a quiet week still shows. */
export const weeksOf = (days: readonly string[]): string[] => {
  const [first] = days;
  const last = days.at(-1);

  if (first === undefined || last === undefined) {
    return [];
  }

  const weeks: string[] = [];

  for (
    let week = weekOf(first);
    week <= weekOf(last);
    week = dayOf(new Date(new Date(`${week}T00:00:00Z`).getTime() + 7 * DAY_MS))
  ) {
    weeks.push(week);
  }

  return weeks;
};

export interface Series {
  /** The stacked or drawn lines, in a stable order. */
  readonly keys: readonly string[];
  /** One row per day (or week), zeros where nothing happened. */
  readonly rows: readonly {
    readonly label: string;
    readonly values: Readonly<Record<string, number>>;
  }[];
}

export interface Counted {
  readonly day: string;
  readonly key: string;
  readonly count: number;
}

/**
 * Sums `counted` per label and key over the whole axis, with zeros for every
 * label and key combination that has no rows. Labels outside the axis are dropped.
 */
export const seriesOf = (
  counted: readonly Counted[],
  labels: readonly string[],
  bucket: (day: string) => string = (day) => day
): Series => {
  const keys = [...new Set(counted.map((row) => row.key))].toSorted();
  const sums = new Map<string, number>();

  for (const row of counted) {
    const id = `${bucket(row.day)}|${row.key}`;

    sums.set(id, (sums.get(id) ?? 0) + row.count);
  }

  return {
    keys,
    rows: labels.map((label) => ({
      label,
      values: Object.fromEntries(
        keys.map((key) => [key, sums.get(`${label}|${key}`) ?? 0])
      ),
    })),
  };
};

export const sumOf = (counted: readonly Counted[]): number =>
  counted.reduce((total, row) => total + row.count, 0);

export interface FeedbackStamp {
  readonly created_at: string;
  readonly face: Face | null;
  readonly submission_id: string | null;
  readonly id: string;
}

/**
 * Feedback per week by face. A Send with several notes stores one row per note,
 * all with the same face, so a face counts once per submission. `submissions`
 * counts every Send, with or without a face.
 */
export interface FeedbackSeries {
  readonly series: Series;
  readonly submissions: number;
}

export const feedbackSeries = (
  rows: readonly FeedbackStamp[],
  days: readonly string[]
): FeedbackSeries => {
  const once = new Map<string, FeedbackStamp>();

  for (const row of rows) {
    const submission = row.submission_id ?? row.id;

    if (!once.has(submission)) {
      once.set(submission, row);
    }
  }

  const counted = [...once.values()].flatMap((row) =>
    row.face === null
      ? []
      : [{ count: 1, day: row.created_at.slice(0, 10), key: row.face }]
  );

  const plain = seriesOf(counted, weeksOf(days), weekOf);

  return {
    // All three faces are always there, in the order the form shows them, so the legend and colours don't jump.
    series: {
      keys: FACES,
      rows: plain.rows.map((row) => ({
        label: row.label,
        values: Object.fromEntries(
          FACES.map((face) => [face, row.values[face] ?? 0])
        ),
      })),
    },
    submissions: once.size,
  };
};

const SeriesSchema = z.object({
  keys: z.array(z.string()).readonly(),
  rows: z
    .array(
      z.object({
        label: z.string(),
        values: z.record(z.string(), z.number()).readonly(),
      })
    )
    .readonly(),
});

export const StatsSchema = z.object({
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

export type Stats = z.infer<typeof StatsSchema>;

const PullSchema = z.object({
  merged: z.boolean(),
  number: z.number(),
  state: z.string(),
  title: z.string(),
  url: z.string(),
});

export type PullRequest = z.infer<typeof PullSchema>;

export const IssueSchema = z.object({
  number: z.number(),
  pulls: z.array(PullSchema),
  state: z.string(),
  stateReason: z.string().nullable(),
  title: z.string(),
  url: z.string(),
});

export type Issue = z.infer<typeof IssueSchema>;

export const FeedbackRowSchema = z.object({
  app_version: z.string().nullable(),
  channel: z.string().nullable(),
  created_at: z.string(),
  face: z.enum(FACES).nullable(),
  id: z.string(),
  linked_issue: z.string().nullable(),
  notes: z.string(),
  os: z.string().nullable(),
  submission_id: z.string().nullable(),
  theme: z.string().nullable(),
  triage_status: z.string(),
});

export type FeedbackRow = z.infer<typeof FeedbackRowSchema>;

export const FeedbackReplySchema = z.object({
  githubError: z.string().nullable(),
  issues: z.record(z.string(), IssueSchema).nullable(),
  rows: z.array(FeedbackRowSchema),
});

export type FeedbackReply = z.infer<typeof FeedbackReplySchema>;

const ISSUE_REF =
  /^(?:inset-shelf|levinbaenninger)\/inset-shelf#(?<number>\d+)$/u;

/**
 * The issue number in a stored link such as `inset-shelf/inset-shelf#151`.
 * The repository moved from `levinbaenninger`, so older rows name the old
 * owner; both mean the same issue. Anything else is not ours: null.
 */
export const issueNumber = (linked: string | null): number | null => {
  const match = ISSUE_REF.exec(linked?.trim() ?? "");

  return match?.groups?.number === undefined
    ? null
    : Number(match.groups.number);
};

/** What a PR badge says: merged beats closed. */
export const pullState = (pull: PullRequest): "merged" | "open" | "closed" => {
  if (pull.merged) {
    return "merged";
  }

  return pull.state.toUpperCase() === "OPEN" ? "open" : "closed";
};
