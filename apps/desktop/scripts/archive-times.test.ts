import { describe, expect, it } from "vite-plus/test";

import { archivedToday } from "./archive-times.ts";

const localDay = (date: Date): string => date.toDateString();

describe(archivedToday, () => {
  it("keeps the Today items on today, in order and past, at any clock time", () => {
    const midnight = new Date(2026, 11, 1);

    const clocks = [
      ...Array.from(
        { length: 24 * 60 },
        (_, minute) => new Date(midnight.getTime() + minute * 60_000)
      ),
      new Date(2026, 11, 1, 23, 59, 59, 999),
    ];

    for (const now of clocks) {
      const [first, second, third] = archivedToday(now);
      const times = [first, second, third].map((iso) => new Date(iso));

      expect({ days: times.map(localDay), now: now.toString() }).toStrictEqual({
        days: times.map(() => localDay(now)),
        now: now.toString(),
      });
      expect(times.filter((time) => time > now)).toStrictEqual([]);
      // ISO times in UTC sort as text.
      expect(first >= second && second >= third).toBeTruthy();
    }
  });
});
