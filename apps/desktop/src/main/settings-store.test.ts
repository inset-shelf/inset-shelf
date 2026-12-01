import { setTimeout as sleep } from "node:timers/promises";

import { DEFAULT_SETTINGS } from "@shared/settings";
import { describe, expect, it } from "vite-plus/test";

import { openSettingsStore } from "./settings-store";

const memoryFs = (initial: Record<string, string>) => {
  const files = new Map(Object.entries(initial));

  return {
    files,
    readFile: async (file: string): Promise<string> => {
      const text = files.get(file);

      if (text === undefined) {
        throw new Error("ENOENT");
      }

      return await Promise.resolve(text);
    },
    writeAtomic: async (file: string, data: string | Uint8Array) => {
      files.set(file, String(data));
      await Promise.resolve();
    },
  };
};

describe(openSettingsStore, () => {
  it("starts from the defaults without a file", async () => {
    const store = await openSettingsStore("/data", memoryFs({}));

    expect(store.current()).toStrictEqual(DEFAULT_SETTINGS);
  });

  it("writes a change and reads it back", async () => {
    const fs = memoryFs({});
    const first = await openSettingsStore("/data", fs);

    await first.update({ markDoneOnCopy: true });

    const second = await openSettingsStore("/data", fs);

    expect(second.current()).toStrictEqual({
      ...DEFAULT_SETTINGS,
      markDoneOnCopy: true,
    });
  });

  it("keeps the last change when an earlier write finishes late", async () => {
    const fs = memoryFs({});
    let calls = 0;

    const slow = {
      ...fs,
      writeAtomic: async (file: string, data: string | Uint8Array) => {
        calls += 1;

        // The first write is slow: without a queue it would land last.
        await sleep(calls === 1 ? 30 : 0);
        await fs.writeAtomic(file, data);
      },
    };

    const store = await openSettingsStore("/data", slow);

    await Promise.all([
      store.update({ markDoneOnCopy: true }),
      store.update({ markDoneOnCopy: false }),
    ]);

    const reopened = await openSettingsStore("/data", fs);

    expect(reopened.current().markDoneOnCopy).toBeFalsy();
  });
});
