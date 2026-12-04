import { describe, expect, it } from "vite-plus/test";

import {
  detailOps,
  hasDetails,
  mergeDescription,
  captureText,
} from "./capture-details";
import { ItemIdSchema } from "./shelf";

const id = ItemIdSchema.parse("11111111-1111-4111-8111-111111111111");

describe(mergeDescription, () => {
  it("joins the note and the description after a blank line", () => {
    expect(mergeDescription(" note ", "more")).toBe("note\n\nmore");
  });

  it("keeps whichever one is present", () => {
    expect(mergeDescription("note", " ")).toBe("note");
    expect(mergeDescription("", "more")).toBe("more");
  });
});

describe(detailOps, () => {
  let n = 0;

  const newId = (): string => `step-${String((n += 1))}`;

  it("adds nothing for empty details", () => {
    expect(
      detailOps(id, { description: " ", due: null, steps: ["", "  "] }, newId)
    ).toStrictEqual([]);
  });

  it("builds description, steps and due ops", () => {
    n = 0;

    expect(
      detailOps(
        id,
        { description: " d ", due: "2026-12-01", steps: ["a", " ", " b "] },
        newId
      )
    ).toStrictEqual([
      { description: "d", id, type: "setDescription" },
      {
        id,
        steps: [
          { done: false, id: "step-1", text: "a" },
          { done: false, id: "step-2", text: "b" },
        ],
        type: "setSteps",
      },
      { due: "2026-12-01", id, type: "setDue" },
    ]);
  });
});

describe(hasDetails, () => {
  it("is true only for content", () => {
    expect(hasDetails({})).toBeFalsy();
    expect(hasDetails({ steps: [""] })).toBeFalsy();
    expect(hasDetails({ steps: ["x"] })).toBeTruthy();
    expect(hasDetails({ due: "2026-12-01" })).toBeTruthy();
  });
});

describe(captureText, () => {
  const page = {
    app: "Safari",
    title: "Release notes",
    url: "https://example.com/notes",
  };

  it("keeps what was typed", () => {
    expect(captureText("  Ask Levin  ", page, [])).toBe("Ask Levin");
  });

  it("names a note without words after its windows", () => {
    expect(
      captureText(" ", page, [
        { app: "Figma", title: "Pitch" },
        { app: "Notes", title: null },
      ])
    ).toBe("Pitch · Notes");
  });

  it("names it after the page or window it was captured beside", () => {
    expect(captureText("", page, [])).toBe("Release notes");
    expect(captureText("", { app: null, title: null, url: page.url }, [])).toBe(
      page.url
    );
  });

  it("has nothing to name it after without a source or windows", () => {
    expect(captureText("", null, [])).toBe("");
  });
});
