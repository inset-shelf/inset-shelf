import { describe, expect, it } from "vite-plus/test";

import {
  feedbackSeries,
  issueNumber,
  lastDays,
  parsePeriod,
  pullState,
  seriesOf,
  sumOf,
  weekOf,
  weeksOf,
} from "./dashboard";

const NOW = new Date("2026-12-16T10:00:00Z");

describe(parsePeriod, () => {
  it("defaults to 30 and accepts 7, 30 and 90", () => {
    expect(parsePeriod(null)).toBe(30);
    expect(parsePeriod("7")).toBe(7);
    expect(parsePeriod("90")).toBe(90);
  });

  it.each(["0", "8", "30 ", "abc", ""])("rejects %j", (value) => {
    expect(parsePeriod(value)).toBeNull();
  });
});

describe(lastDays, () => {
  it("ends today, oldest first, across a month boundary", () => {
    expect(lastDays(new Date("2026-01-02T23:59:00Z"), 4)).toStrictEqual([
      "2025-12-30",
      "2025-12-31",
      "2026-01-01",
      "2026-01-02",
    ]);
  });
});

describe(weekOf, () => {
  it("is the Monday of the week", () => {
    expect(weekOf("2026-12-14")).toBe("2026-12-14");
    expect(weekOf("2026-12-20")).toBe("2026-12-14");
    expect(weekOf("2026-12-21")).toBe("2026-12-21");
  });
});

describe(weeksOf, () => {
  it("lists every week in the range", () => {
    expect(weeksOf(lastDays(NOW, 30))).toStrictEqual([
      "2026-11-16",
      "2026-11-23",
      "2026-11-30",
      "2026-12-07",
      "2026-12-14",
    ]);
  });

  it("is empty without days", () => {
    expect(weeksOf([])).toStrictEqual([]);
  });
});

describe(seriesOf, () => {
  it("fills the quiet labels with zeros and sums per key", () => {
    const labels = ["2026-12-14", "2026-12-15", "2026-12-16"];

    const series = seriesOf(
      [
        { count: 2, day: "2026-12-14", key: "mac" },
        { count: 3, day: "2026-12-14", key: "mac" },
        { count: 1, day: "2026-12-16", key: "win" },
        { count: 9, day: "2020-01-01", key: "mac" },
      ],
      labels
    );

    expect(series.keys).toStrictEqual(["mac", "win"]);
    expect(series.rows.map((row) => row.values)).toStrictEqual([
      { mac: 5, win: 0 },
      { mac: 0, win: 0 },
      { mac: 0, win: 1 },
    ]);
  });

  it("has rows but no keys when empty", () => {
    expect(seriesOf([], ["2026-12-16"])).toStrictEqual({
      keys: [],
      rows: [{ label: "2026-12-16", values: {} }],
    });
  });
});

describe(sumOf, () => {
  it("adds the counts", () => {
    expect(
      sumOf([
        { count: 2, day: "d", key: "k" },
        { count: 5, day: "d", key: "k" },
      ])
    ).toBe(7);
  });
});

const stamp = (
  id: string,
  at: string,
  face: "good" | "bad" | null,
  sub?: string
) => ({
  created_at: at,
  face,
  id,
  submission_id: sub ?? id,
});

describe(feedbackSeries, () => {
  it("counts a face once per submission and every submission once", () => {
    const { series, submissions } = feedbackSeries(
      [
        stamp("a", "2026-12-15T08:00:00.000Z", "good", "s1"),
        stamp("b", "2026-12-15T08:00:00.000Z", "good", "s1"),
        stamp("c", "2026-12-16T08:00:00.000Z", "bad"),
        stamp("d", "2026-12-16T09:00:00.000Z", null),
      ],
      lastDays(NOW, 7)
    );

    expect(submissions).toBe(3);
    expect(series.keys).toStrictEqual(["good", "okay", "bad"]);
    // Seven days ending Wednesday 16 December reach back into the week before.
    expect(series.rows.map((each) => each.values)).toStrictEqual([
      { bad: 0, good: 0, okay: 0 },
      { bad: 1, good: 1, okay: 0 },
    ]);
  });

  it("gives a week of zeros for each quiet week", () => {
    const { series } = feedbackSeries([], lastDays(NOW, 30));

    expect(series.rows).toHaveLength(5);
    expect(series.rows.every((each) => each.values.good === 0)).toBeTruthy();
  });
});

describe(issueNumber, () => {
  it.each([
    ["inset-shelf/inset-shelf#151", 151],
    ["levinbaenninger/inset-shelf#7", 7],
    [" inset-shelf/inset-shelf#12 ", 12],
  ])("reads %j", (link, number) => {
    expect(issueNumber(link)).toBe(number);
  });

  it.each([null, "", "other/repo#3", "inset-shelf/inset-shelf#", "#5", "151"])(
    "ignores %j",
    (link) => {
      expect(issueNumber(link)).toBeNull();
    }
  );
});

describe(pullState, () => {
  const pull = {
    merged: false,
    number: 1,
    state: "OPEN",
    title: "t",
    url: "u",
  };

  it("says merged before closed", () => {
    expect(pullState(pull)).toBe("open");
    expect(pullState({ ...pull, state: "CLOSED" })).toBe("closed");
    expect(pullState({ ...pull, merged: true, state: "MERGED" })).toBe(
      "merged"
    );
  });
});
