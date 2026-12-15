import { setTimeout as sleep } from "node:timers/promises";

import { describe, expect, it } from "vite-plus/test";

import { settleWithin } from "./settle-within";

/** Work that doesn't settle while a test runs (its timer doesn't hold the process open). */
const never = sleep(60_000, "late", { ref: false });

describe(settleWithin, () => {
  it("gives the work's result when it settles in time", async () => {
    await expect(
      settleWithin(Promise.resolve("front"), 1000, async () => {
        await never;
      })
    ).resolves.toBe("front");
  });

  it("gives null when the time runs out first, without waiting for the work", async () => {
    await expect(settleWithin(never, 1000, async () => {})).resolves.toBeNull();
  });

  it("gives null when the work fails", async () => {
    await expect(
      settleWithin(Promise.reject(new Error("no window")), 1000, async () => {
        await never;
      })
    ).resolves.toBeNull();
  });
});
