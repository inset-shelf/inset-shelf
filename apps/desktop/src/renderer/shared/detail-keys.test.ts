import { describe, expect, it } from "vite-plus/test";

import { detailEnter } from "./detail-keys";

const press = (key: string, shiftKey = false, isComposing = false) => ({
  isComposing,
  key,
  shiftKey,
});

describe(detailEnter, () => {
  it("saves on Enter from the description and the steps, as the note does", () => {
    expect([
      detailEnter(press("Enter"), "description"),
      detailEnter(press("Enter"), "step"),
    ]).toStrictEqual(["save", "save"]);
  });

  it("makes room for more on Shift+Enter: a new line, or the next step", () => {
    expect([
      detailEnter(press("Enter", true), "description"),
      detailEnter(press("Enter", true), "step"),
    ]).toStrictEqual(["newLine", "newStep"]);
  });

  it("leaves other keys and an input method's Enter to the field", () => {
    expect([
      detailEnter(press("a"), "description"),
      detailEnter(press("Enter", false, true), "step"),
      detailEnter(press("Enter", true, true), "description"),
    ]).toStrictEqual([null, null, null]);
  });
});
