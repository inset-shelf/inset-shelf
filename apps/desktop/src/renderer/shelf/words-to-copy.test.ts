import { describe, expect, it } from "vite-plus/test";

import { hasWordsToCopy } from "./words-to-copy";

describe(hasWordsToCopy, () => {
  it("is false for a caret alone in a text field, which copies nothing", () => {
    expect(
      hasWordsToCopy({ selectionEnd: 4, selectionStart: 4 }, null)
    ).toBeFalsy();
  });

  it("is true for words selected in a text field, which the page's own selection doesn't show", () => {
    expect(
      hasWordsToCopy(
        { selectionEnd: 9, selectionStart: 4 },
        { isCollapsed: true }
      )
    ).toBeTruthy();
  });

  it("leaves the copy to a field that reports no range", () => {
    expect(
      hasWordsToCopy({ selectionEnd: null, selectionStart: null }, null)
    ).toBeTruthy();
  });

  it("goes by the page's selection anywhere else, a note field included", () => {
    expect([
      hasWordsToCopy(null, { isCollapsed: false }),
      hasWordsToCopy(null, { isCollapsed: true }),
      hasWordsToCopy(null, null),
    ]).toStrictEqual([true, false, false]);
  });
});
