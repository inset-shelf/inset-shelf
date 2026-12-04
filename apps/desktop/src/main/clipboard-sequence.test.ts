import { PassThrough } from "node:stream";
import { setTimeout as sleep } from "node:timers/promises";

import { describe, expect, it } from "vite-plus/test";

import { createSequenceReader, sequenceCommand } from "./clipboard-sequence";
import type { SequenceCommand } from "./clipboard-sequence";

const COMMAND: SequenceCommand = { args: [], file: "/helper" };

const SNIPPING_TOOL = String.raw`C:\Program Files\WindowsApps\Microsoft.ScreenSketch_11.2609.15.0_x64__8wekyb3d8bbwe\SnippingTool\SnippingTool.exe`;

/** What a helper answers the line it is sent, `asked`; null for no answer at all. */
type Answer = (asked: string) => string | null;

/** A helper process answering each line it is sent with `answer`. */
const fakeProcess = (answer: Answer) => {
  const stdin = new PassThrough();
  const stdout = new PassThrough();

  stdin.on("data", (sent: Buffer) => {
    const line = answer(sent.toString().trim());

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

const fakeHelper = (answer: Answer) => {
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
    await expect(reader.changes()).resolves.toBeNull();
  });

  it("answers the counter with the changes the helper's listener recorded, oldest first, when asked for them, and the counter alone otherwise", async () => {
    const helper = fakeHelper((asked) =>
      asked === "changes" ? `41\t+\t40\t${SNIPPING_TOOL}\t41\t` : "41"
    );

    const reader = createSequenceReader(COMMAND, helper.start);

    await expect(reader.changes()).resolves.toStrictEqual({
      changes: [
        { owner: SNIPPING_TOOL, seq: 40 },
        { owner: null, seq: 41 },
      ],
      seq: 41,
    });
    await expect(reader.read()).resolves.toBe(41);
    expect(helper.spawned).toHaveLength(1);
  });

  it("answers no changes while the listener has recorded none", async () => {
    const helper = fakeHelper(() => "41\t+");
    const reader = createSequenceReader(COMMAND, helper.start);

    await expect(reader.changes()).resolves.toStrictEqual({
      changes: [],
      seq: 41,
    });
  });

  it.each([
    ["the helper says nothing listens", "41\t-"],
    ["the helper answers with the counter alone, as on macOS", "41"],
    ["a change's count is no number", `41\t+\tsoon\t${SNIPPING_TOOL}`],
    ["a change's count is missing", `41\t+\t\t${SNIPPING_TOOL}`],
    ["a change is cut short", `41\t+\t40\t${SNIPPING_TOOL}\t41`],
  ])(
    "answers the counter without a record of changes when %s, and keeps the helper",
    async (_, answer) => {
      const helper = fakeHelper(() => answer);
      const reader = createSequenceReader(COMMAND, helper.start);

      await expect(reader.changes()).resolves.toStrictEqual({
        changes: null,
        seq: 41,
      });
      expect(helper.spawned[0]?.killed).toBeFalsy();
    }
  );

  it("answers nothing for the changes when the system has no counter, and keeps the helper", async () => {
    const helper = fakeHelper(() => "none");
    const reader = createSequenceReader(COMMAND, helper.start);

    await expect(reader.changes()).resolves.toBeNull();
    expect(helper.spawned[0]?.killed).toBeFalsy();
  });

  it("gives up on a helper whose answer for the changes starts with something other than a counter", async () => {
    const helper = fakeHelper(() => `soon\t+`);
    const reader = createSequenceReader(COMMAND, helper.start);

    await expect(reader.changes()).resolves.toBeNull();
    expect(helper.spawned[0]?.killed).toBeTruthy();
  });

  it("tells the helper to forget the changes it recorded once they went unasked for the record's time, counted from the latest ask", async () => {
    const sent: string[] = [];

    const helper = fakeHelper((asked) => {
      sent.push(asked);

      return asked === "changes" ? "41\t+" : "41";
    });

    const reader = createSequenceReader(COMMAND, helper.start, 200);

    await reader.changes();
    await sleep(100);
    await reader.changes();
    await sleep(120);
    expect(sent).not.toContain("forget");
    await sleep(150);
    expect(sent.filter((asked) => asked === "forget")).toHaveLength(1);
    expect(helper.spawned).toHaveLength(1);
    reader.stop();
  });
});
