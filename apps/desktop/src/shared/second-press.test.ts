import { describe, expect, it } from "vite-plus/test";

import { bindingText } from "./keybindings";
import { receiptHint } from "./second-press";

describe(receiptHint, () => {
  it("names the second key as the system writes it", () => {
    expect(receiptHint(bindingText("Shift", true))).toBe("⇧ Add note");
    expect(receiptHint(bindingText("Control+Alt+N", true))).toBe(
      "⌃⌥N Add note"
    );
  });
});
