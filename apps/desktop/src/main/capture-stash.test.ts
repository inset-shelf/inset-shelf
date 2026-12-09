import {
  ATTACHMENTS_MAX,
  SectionIdSchema,
  WindowIdSchema,
} from "@shared/shelf";
import { describe, expect, it } from "vite-plus/test";

import {
  joinedStash,
  joinPlace,
  nextStash,
  putAsideFor,
  stashedDraft,
} from "./capture-stash";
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
  it("keeps the raw text, the details, the kept selection and the note's section", () => {
    expect(
      nextStash(null, {
        draft: page({
          details: { due: "2026-12-01", steps: ["Buy"] },
          section: { sectionId: SECTION },
          text: "Milk #2",
        }),
        fromStash: false,
        selection: SELECTION,
      })
    ).toStrictEqual({
      details: { due: "2026-12-01", steps: ["Buy"] },
      section: { sectionId: SECTION },
      selection: SELECTION,
      text: "Milk #2",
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

  it("keeps the bullets choice with the words, but not alone", () => {
    expect(
      nextStash(null, {
        draft: page({ details: { keepBullets: true }, text: "- a" }),
        fromStash: false,
        selection: null,
      })
    ).toStrictEqual({
      details: { keepBullets: true },
      selection: null,
      text: "- a",
    });
    expect(
      nextStash(waiting, {
        draft: page({ details: { keepBullets: true }, text: " " }),
        fromStash: false,
        selection: null,
      })
    ).toBe(waiting);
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
  it("gives the page the text, details and section to put back", () => {
    expect(
      stashedDraft({ ...waiting, section: { newSection: "Office move" } })
    ).toStrictEqual({
      details: { description: "Older" },
      section: { newSection: "Office move" },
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

describe("a stash with a source and linked windows", () => {
  const SOURCE = { app: "Safari", title: "Docs" };
  const LINKED = { id: "w1", description: "" };

  it("keeps windows alone as a draft, with the source beside them", () => {
    expect(
      nextStash(null, {
        draft: page({ keepSelection: false }),
        fromStash: false,
        selection: null,
        source: SOURCE,
        windows: [LINKED],
      })
    ).toStrictEqual({
      details: null,
      selection: null,
      source: SOURCE,
      text: "",
      windows: [LINKED],
    });
  });

  it("is no draft with only a source: a waiting stash stays", () => {
    expect(
      nextStash(waiting, {
        draft: page({ keepSelection: false }),
        fromStash: false,
        selection: null,
        source: SOURCE,
      })
    ).toBe(waiting);
  });

  it("forgets a source whose chip was removed", () => {
    expect(
      nextStash(null, {
        draft: page({ keepSource: false, text: "Note" }),
        fromStash: false,
        selection: null,
        source: SOURCE,
      })
    ).toStrictEqual({
      details: null,
      selection: null,
      source: null,
      text: "Note",
    });
  });
});

describe("a stash put aside again after a screenshot", () => {
  it("keeps the source and the linked windows beside the new picture", () => {
    const shot = { heightPx: 2, id: "shot", thumbUrl: "data:", widthPx: 3 };
    const source = { app: "Safari", title: "Docs" };

    const linked = {
      description: "Spec",
      id: WindowIdSchema.parse(crypto.randomUUID()),
    };

    const draft = page({
      attachments: ["shot"],
      keepSelection: false,
      windows: [linked],
    });

    const before = nextStash(null, {
      draft,
      fromStash: false,
      selection: null,
      source,
      windows: [linked],
    });

    expect(
      nextStash(before, {
        attachments: [shot],
        draft,
        fromStash: false,
        selection: null,
        source,
        windows: [linked],
      })
    ).toStrictEqual({
      attachments: [shot],
      details: null,
      selection: null,
      source,
      text: "",
      windows: [linked],
    });
  });
});

describe("a stash whose source chip was removed", () => {
  it("gives the page back the removal", () => {
    expect(stashedDraft({ ...waiting, source: null })).toStrictEqual({
      details: { description: "Older" },
      keepSource: false,
      text: "Older note",
    });
  });
});

describe("waiting files", () => {
  const FILE = { id: "file-1", name: "Quote.pdf" };

  it("are a draft alone, and come back with it", () => {
    const stash = nextStash(null, {
      draft: page({ files: [FILE.id] }),
      files: [FILE],
      fromStash: false,
      selection: null,
    });

    expect(stash).toStrictEqual({
      details: null,
      files: [FILE],
      selection: null,
      text: "",
    });
    expect(stash === null ? null : stashedDraft(stash)).toStrictEqual({
      details: null,
      files: [FILE],
      text: "",
    });
  });
});

describe(putAsideFor, () => {
  const A = "item-a";
  const B = "item-b";
  const held = { item: A, stash: waiting };

  it("keeps A's draft for A when B's empty draft leaves the stash as it was", () => {
    const next = nextStash(held.stash, {
      draft: page(),
      fromStash: false,
      selection: null,
    });

    expect(putAsideFor(held, next, B)).toStrictEqual(held);
  });

  it("gives the stash to B once B's own draft replaces it", () => {
    const next = nextStash(held.stash, {
      draft: page({ text: "On B" }),
      fromStash: false,
      selection: null,
    });

    expect(putAsideFor(held, next, B)).toStrictEqual({ item: B, stash: next });
  });

  it("belongs to nobody once emptied", () => {
    expect(putAsideFor(held, null, B)).toStrictEqual({
      item: undefined,
      stash: null,
    });
  });
});

describe(joinPlace, () => {
  const ONE = { pictures: 1 };

  it("joins the capture that shows, which takes it in its own fields", () => {
    expect(
      joinPlace({
        adding: ONE,
        captureStash: { pictures: 0 },
        editStash: null,
        open: { pictures: 2 },
      })
    ).toStrictEqual({ kind: "open" });
  });

  it("joins the draft that comes back next while none shows: a saved item's first", () => {
    expect(
      joinPlace({
        adding: ONE,
        captureStash: { pictures: 0 },
        editStash: { pictures: 0 },
        open: null,
      })
    ).toStrictEqual({ editing: true, kind: "waiting" });
    expect(
      joinPlace({
        adding: ONE,
        captureStash: { pictures: 0 },
        editStash: null,
        open: null,
      })
    ).toStrictEqual({ editing: false, kind: "waiting" });
  });

  it("starts a draft of its own when nothing waits", () => {
    expect(
      joinPlace({
        adding: ONE,
        captureStash: null,
        editStash: null,
        open: null,
      })
    ).toStrictEqual({ kind: "fresh" });
  });

  it("refuses a picture the note has no room for, and never drops one it holds", () => {
    expect(
      joinPlace({
        adding: ONE,
        captureStash: null,
        editStash: null,
        open: { pictures: ATTACHMENTS_MAX },
      })
    ).toStrictEqual({ kind: "full" });
    expect(
      joinPlace({
        adding: ONE,
        captureStash: { pictures: ATTACHMENTS_MAX },
        editStash: null,
        open: null,
      })
    ).toStrictEqual({ kind: "full" });
    // Files take no picture's place.
    expect(
      joinPlace({
        adding: { pictures: 0 },
        captureStash: { pictures: ATTACHMENTS_MAX },
        editStash: null,
        open: null,
      })
    ).toStrictEqual({ editing: false, kind: "waiting" });
  });
});

describe(joinedStash, () => {
  const SHOT = { heightPx: 1, id: "shot-1", thumbUrl: "", widthPx: 1 };
  const FILE = { id: "file-1", name: "Quote.pdf" };

  it("adds to what waits, keeping its words, details and source", () => {
    expect(
      joinedStash(
        { ...waiting, attachments: [SHOT], source: "Safari" },
        { attachments: [{ ...SHOT, id: "shot-2" }], files: [FILE] }
      )
    ).toStrictEqual({
      ...waiting,
      attachments: [SHOT, { ...SHOT, id: "shot-2" }],
      files: [FILE],
      source: "Safari",
    });
  });

  it("starts a draft with the picture and where it was taken, and the words typed on the preview", () => {
    expect(
      joinedStash(null, {
        attachments: [SHOT],
        source: "Safari",
        text: "l",
      })
    ).toStrictEqual({
      attachments: [SHOT],
      details: null,
      selection: null,
      source: "Safari",
      text: "l",
    });
  });
});
