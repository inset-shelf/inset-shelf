import { describe, expect, it } from "vite-plus/test";

import {
  parseThreadIndex,
  threadLinkIn,
  threadOfWindow,
} from "./codex-threads";

const INDEX = [
  '{"id":"019d0d00-a87b-78a3-b06e-39efae806c96","thread_name":"Plan","updated_at":"2026-03-20T20:51:32Z"}',
  "not json",
  '{"id":"01a0a981-8186-7a92-af7d-c414d6adda1a","thread_name":"Plan","updated_at":"2026-09-16T09:17:54Z"}',
  '{"id":"bad","thread_name":"Other","updated_at":"2026-09-16T09:17:54Z"}',
  '{"id":"03c2cba3-a3a8-7cb4-b1c0-e636f8fffc3c","thread_name":"Budget","updated_at":"2026-04-02T10:00:00Z"}',
].join("\n");

const line = (id: string) =>
  JSON.stringify({ id, thread_name: "T", updated_at: "x" });

describe(parseThreadIndex, () => {
  it("keeps only real UUID thread ids", () => {
    const threads = parseThreadIndex(
      [
        line("019d0d00-a87b-78a3-b06e-39efae806c96"),
        line("-".repeat(36)),
        line("019d0d00a87b78a3b06e39efae806c96----"),
        line("019d0d00-a87b-78a3-b06e-39efae806c9?"),
      ].join("\n")
    );

    expect(threads.map((thread) => thread.id)).toStrictEqual([
      "019d0d00-a87b-78a3-b06e-39efae806c96",
    ]);
  });
});

describe(threadOfWindow, () => {
  it("finds the one thread with the window's title, skipping lines it can't read", () => {
    const threads = parseThreadIndex(INDEX);

    expect(threads).toHaveLength(3);
    expect(threadOfWindow(threads, "Budget", false)).toBe(
      "03c2cba3-a3a8-7cb4-b1c0-e636f8fffc3c"
    );
    expect(threadOfWindow(threads, "Other", false)).toBeNull();
  });

  it("finds no thread for a title two threads have: nothing says which is in front, so never the newer one", () => {
    const threads = parseThreadIndex(INDEX);

    expect({
      mac: threadOfWindow(threads, "Plan", false),
      windows: threadOfWindow(threads, "Plan - ChatGPT", true),
      windowsSaved: threadOfWindow(threads, "Plan", true),
    }).toStrictEqual({ mac: null, windows: null, windowsSaved: null });
  });

  it("finds a thread the index lists more than once, as it does after each change to it", () => {
    const threads = parseThreadIndex(
      [
        INDEX,
        '{"id":"03c2cba3-a3a8-7cb4-b1c0-e636f8fffc3c","thread_name":"Budget","updated_at":"2026-10-02T08:00:00Z"}',
      ].join("\n")
    );

    expect(threadOfWindow(threads, "Budget", false)).toBe(
      "03c2cba3-a3a8-7cb4-b1c0-e636f8fffc3c"
    );
    expect(threadOfWindow(threads, "Budget - ChatGPT", true)).toBe(
      "03c2cba3-a3a8-7cb4-b1c0-e636f8fffc3c"
    );
  });

  // Windows ends a window's title with the app's name; the shelf keeps the title as read, and items kept before kept it without.
  it("finds the thread from the title as the window has it or without ChatGPT's name", () => {
    const threads = parseThreadIndex(INDEX);

    expect(threadOfWindow(threads, "Budget - ChatGPT", true)).toBe(
      "03c2cba3-a3a8-7cb4-b1c0-e636f8fffc3c"
    );
    expect(threadOfWindow(threads, "Budget", true)).toBe(
      "03c2cba3-a3a8-7cb4-b1c0-e636f8fffc3c"
    );
    expect(threadOfWindow(threads, "Other - ChatGPT", true)).toBeNull();
  });

  it("links no thread for a title that is one thread as Windows shows it and another's own name, but finds either by its name alone", () => {
    const threads = parseThreadIndex(
      [
        INDEX,
        '{"id":"02b1ba92-9297-7ba3-b0bf-d525e7eeeb2b","thread_name":"Budget - ChatGPT","updated_at":"2026-10-01T08:00:00Z"}',
      ].join("\n")
    );

    expect({
      ambiguous: threadOfWindow(threads, "Budget - ChatGPT", true),
      saved: threadOfWindow(threads, "Budget", true),
      shown: threadOfWindow(threads, "Budget - ChatGPT - ChatGPT", true),
    }).toStrictEqual({
      ambiguous: null,
      saved: "03c2cba3-a3a8-7cb4-b1c0-e636f8fffc3c",
      shown: "02b1ba92-9297-7ba3-b0bf-d525e7eeeb2b",
    });
    // A Mac's caption, or a title an item saved, is the thread's own name first.
    expect(threadOfWindow(threads, "Budget - ChatGPT", false)).toBe(
      "02b1ba92-9297-7ba3-b0bf-d525e7eeeb2b"
    );
  });
});

describe(threadLinkIn, () => {
  it("links the one thread with the title, and none where two have it: a note written beside that window is never given the other thread's link", () => {
    expect(threadLinkIn(INDEX, "Budget", false)).toBe(
      "codex://threads/03c2cba3-a3a8-7cb4-b1c0-e636f8fffc3c"
    );
    expect(threadLinkIn(INDEX, "Plan", false)).toBeNull();
    expect(threadLinkIn(INDEX, "Plan - ChatGPT", true)).toBeNull();
  });
});
