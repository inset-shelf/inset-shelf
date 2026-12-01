import { SectionIdSchema } from "@shared/shelf";
import { describe, expect, it } from "vite-plus/test";

import { nextStash, stashedDraft } from "./capture-stash";
import type { CaptureStash, PageDraft } from "./capture-stash";

const SECTION = SectionIdSchema.parse(crypto.randomUUID());
const SELECTION = { text: "Quoted" };

const page = (overrides: Partial<PageDraft> = {}): PageDraft => ({
  details: null,
  keepSelection: true,
  text: "",
  ...overrides,
});

const waiting: CaptureStash<typeof SELECTION> = {
  details: { description: "Older" },
  selection: null,
  text: "Older note",
};

describe(nextStash, () => {
  it("keeps the raw text, its #tag too, the details and the kept selection", () => {
    expect(
      nextStash(null, {
        draft: page({
          details: { due: "2026-12-01", steps: ["Buy"] },
          text: "Milk #Groceries",
        }),
        fromStash: false,
        sectionId: SECTION,
        selection: SELECTION,
      })
    ).toStrictEqual({
      details: { due: "2026-12-01", steps: ["Buy"] },
      sectionId: SECTION,
      selection: SELECTION,
      text: "Milk #Groceries",
    });
  });

  it("drops a selection the page removed and details that hold nothing", () => {
    expect(
      nextStash(null, {
        draft: page({
          details: { description: " ", steps: [""] },
          keepSelection: false,
          text: "Note",
        }),
        fromStash: false,
        selection: SELECTION,
      })
    ).toStrictEqual({ details: null, selection: null, text: "Note" });
  });

  it("keeps a selection alone", () => {
    expect(
      nextStash(null, { draft: page(), fromStash: false, selection: SELECTION })
    ).toStrictEqual({ details: null, selection: SELECTION, text: "" });
  });

  it("leaves a waiting stash when a capture with nothing in it hides", () => {
    expect(
      nextStash(waiting, {
        draft: page({ text: "  " }),
        fromStash: false,
        selection: null,
      })
    ).toBe(waiting);
  });

  it("ends the stash when the capture opened from it was emptied", () => {
    expect(
      nextStash(waiting, { draft: page(), fromStash: true, selection: null })
    ).toBeNull();
  });

  it("replaces the stash with a newer draft", () => {
    expect(
      nextStash(waiting, {
        draft: page({ text: "Newer" }),
        fromStash: false,
        selection: null,
      })
    ).toStrictEqual({ details: null, selection: null, text: "Newer" });
  });
});

describe(stashedDraft, () => {
  it("gives the page the text and details to put back", () => {
    expect(stashedDraft({ ...waiting, sectionId: SECTION })).toStrictEqual({
      details: { description: "Older" },
      text: "Older note",
    });
  });
});

describe("a stash with pictures", () => {
  const shot = { heightPx: 2, id: "shot", thumbUrl: "data:", widthPx: 3 };

  it("keeps a draft that holds only a screenshot", () => {
    const stash = nextStash(null, {
      attachments: [shot],
      draft: page({ attachments: ["shot"], keepSelection: false }),
      fromStash: false,
      selection: SELECTION,
    });

    expect(stash).toStrictEqual({
      attachments: [shot],
      details: null,
      selection: null,
      text: "",
    });
    expect(stash === null ? null : stashedDraft(stash)).toStrictEqual({
      attachments: [shot],
      details: null,
      text: "",
    });
  });
});
