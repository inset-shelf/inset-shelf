import { describe, expect, it } from "vite-plus/test";

import { mergeDraft } from "./merge-draft";

describe(mergeDraft, () => {
  it("takes the draft as is when the composer is empty", () => {
    expect(mergeDraft("", "hello")).toBe("hello");
    expect(mergeDraft("  \n", "hello")).toBe("hello");
  });

  it("appends to existing text on a new line", () => {
    expect(mergeDraft("first", "second")).toBe("first\nsecond");
    expect(mergeDraft("first\n", "second")).toBe("first\nsecond");
  });
});
