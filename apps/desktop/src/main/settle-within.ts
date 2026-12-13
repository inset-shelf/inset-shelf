/**
 * What `work` gives if it settles within `ms`, else null. The work goes on, and a late result or
 * error is dropped: a caller that can't wait uses a quicker answer instead.
 */
export const settleWithin = async <T>(
  work: Promise<T>,
  ms: number,
  wait: (ms: number) => Promise<void>
): Promise<T | null> => {
  const late = Symbol("late");

  const settled = await Promise.race([
    work.catch(() => null),
    (async (): Promise<typeof late> => {
      await wait(ms);

      return late;
    })(),
  ]);

  return settled === late ? null : settled;
};
