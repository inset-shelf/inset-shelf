import { describe, expect, it } from "vite-plus/test";

import { firstMove, receiptHint } from "./second-press";

describe(firstMove, () => {
  it("reads the selection when nothing of Inset's shows", () => {
    expect(firstMove({ card: false, receipt: false })).toBe("readSelection");
  });

  it("opens what the receipt saved, before any copy and before the card", () => {
    expect(firstMove({ card: false, receipt: true })).toBe("editReceipt");
    expect(firstMove({ card: true, receipt: true })).toBe("editReceipt");
  });

  it("adds a screenshot card that shows without the keyboard", () => {
    expect(firstMove({ card: true, receipt: false })).toBe("addCard");
  });
});

describe(receiptHint, () => {
  it("names the keys as the system writes them", () => {
    expect(receiptHint("⇧ ⇧")).toBe("⇧ ⇧ add a note");
    expect(receiptHint("Shift Shift")).toBe("Shift Shift add a note");
  });
});
