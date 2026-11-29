import { PassThrough } from "node:stream";
import { setTimeout as sleep } from "node:timers/promises";

import { describe, expect, it } from "vite-plus/test";

import { createSequenceReader, sequenceCommand } from "./clipboard-sequence";
import type { SequenceCommand } from "./clipboard-sequence";

const COMMAND: SequenceCommand = { args: [], file: "/helper" };

/** A helper process answering each line it is sent with `answer()`, or not at all while that is null. */
const fakeProcess = (answer: () => string | null) => {
  const stdin = new PassThrough();
  const stdout = new PassThrough();

  stdin.on("data", () => {
    const line = answer();

    if (line !== null) {
      stdout.write(`${line}\n`);
    }
  });

  const child = {
    killed: false,
    kill: () => {
      child.killed = true;
    },
    // Neither fails nor exits on its own: nothing to listen for.
    on: () => child,
    stderr: new PassThrough(),
    stdin,
    stdout,
  };

  return child;
};

const fakeHelper = (answer: () => string | null) => {
  const spawned: ReturnType<typeof fakeProcess>[] = [];

  const start = () => {
    const child = fakeProcess(answer);

    spawned.push(child);

    return child;
  };

  return { spawned, start };
};

const settle = async (): Promise<void> => {
  await sleep(10);
};

describe(sequenceCommand, () => {
  it("runs the system helpers by absolute path", () => {
    expect(sequenceCommand("darwin", undefined)?.file).toBe(
      "/usr/bin/osascript"
    );
    expect(sequenceCommand("win32", "D:\\Windows")?.file).toBe(
      "D:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe"
    );
    expect(sequenceCommand("linux", undefined)).toBeNull();
  });
});

describe(createSequenceReader, () => {
  it("waits for the helper to start, then answers the counter", async () => {
    let count = 41;
    const helper = fakeHelper(() => String((count += 1)));
    const reader = createSequenceReader(COMMAND, helper.start);

    // 42 is the helper's first answer, which only shows it started.
    await expect(reader.read()).resolves.toBe(43);
    await expect(reader.read()).resolves.toBe(44);
    expect(helper.spawned).toHaveLength(1);
    reader.stop();
    expect(helper.spawned[0]?.killed).toBeTruthy();
  });

  it("answers concurrent reads one at a time, each with its own answer", async () => {
    let count = 0;
    const helper = fakeHelper(() => String((count += 1)));
    const reader = createSequenceReader(COMMAND, helper.start);

    reader.start();

    const answers = await Promise.all([reader.read(), reader.read()]);

    expect(answers.toSorted((a, b) => (a ?? 0) - (b ?? 0))).toStrictEqual([
      2, 3,
    ]);
    expect(helper.spawned).toHaveLength(1);
  });

  it("answers null when the system has no counter, and keeps the helper", async () => {
    let answer = "none";
    const helper = fakeHelper(() => answer);
    const reader = createSequenceReader(COMMAND, helper.start);

    await expect(reader.read()).resolves.toBeNull();
    await expect(reader.read()).resolves.toBeNull();
    answer = "5";
    await expect(reader.read()).resolves.toBe(5);
    expect(helper.spawned).toHaveLength(1);
    expect(helper.spawned[0]?.killed).toBeFalsy();
  });

  it("gives up on a helper that answers something other than a counter", async () => {
    const helper = fakeHelper(() => "not a number");
    const reader = createSequenceReader(COMMAND, helper.start);

    await expect(reader.read()).resolves.toBeNull();
    expect(helper.spawned[0]?.killed).toBeTruthy();
    // The next read starts a new helper.
    await expect(reader.read()).resolves.toBeNull();
    expect(helper.spawned).toHaveLength(2);
  });

  it("stops starting helpers after repeated failures", async () => {
    const helper = fakeHelper(() => "");
    const reader = createSequenceReader(COMMAND, helper.start);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      // oxlint-disable-next-line no-await-in-loop -- each attempt must fail before the next.
      await reader.read();
      // oxlint-disable-next-line no-await-in-loop -- each attempt must fail before the next.
      await settle();
    }

    expect(helper.spawned).toHaveLength(3);
  });

  it("reads nothing where there is no helper", async () => {
    const reader = createSequenceReader(null);

    await expect(reader.read()).resolves.toBeNull();
  });
});
