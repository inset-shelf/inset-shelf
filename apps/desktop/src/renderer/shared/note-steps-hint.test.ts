import { describe, expect, it } from "vite-plus/test";

import { noteStepsHint } from "./note-steps-hint";

describe(noteStepsHint, () => {
  it("says nothing for a note without checklist lines", () => {
    expect(noteStepsHint("just words", false)).toBeNull();
  });

  it("counts every line and offers to keep bullets", () => {
    expect(noteStepsHint("- [ ] a\n- b", false)).toStrictEqual({
      text: "2 lines will be Next Steps.",
      toggle: "Keep bullets in the note",
    });
  });

  it("counts only boxes once bullets stay, and offers them back", () => {
    expect(noteStepsHint("- [ ] a\n- b", true)).toStrictEqual({
      text: "1 line with a box will be Next Steps. Bullets stay in the note.",
      toggle: "Make bullets Next Steps",
    });
  });

  it("offers no switch when every line has a box", () => {
    expect(noteStepsHint("- [x] a", false)).toStrictEqual({
      text: "1 line will be Next Steps.",
      toggle: null,
    });
  });
});
