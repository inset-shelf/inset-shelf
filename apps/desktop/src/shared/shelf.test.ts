import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { CodePlaceSchema, isCapturedText } from "./code-place";
import { tagHex, tagOf } from "./colors";
import v3Archived from "./fixtures/shelf-v3-archived.json";
import v3 from "./fixtures/shelf-v3.json";
import {
  activeItems,
  applyOp,
  copiedNote,
  archivedItems,
  archivedSectionName,
  archivedStates,
  countArchivedMatches,
  filterArchivedItems,
  fitText,
  groupArchivedByDate,
  storedFilesOf,
  groupItems,
  HexColorSchema,
  idBatches,
  isArchived,
  ITEM_IDS_MAX,
  ItemIdSchema,
  itemsAsList,
  itemsInSection,
  itemSourceText,
  itemText,
  itemTextWithLink,
  listHtmlWithImage,
  nearestPreset,
  NO_META,
  emptyShelf,
  ATTACHMENTS_MAX,
  AttachedImageSchema,
  AttachmentSchema,
  ContextSchema,
  FileItemSchema,
  parseComposer,
  sectionTag,
  parseShelfDocument,
  SectionIdSchema,
  TEXT_MAX,
  ShelfDocSchema,
  ShelfOpSchema,
  StoredFileSchema,
  UNDO_MAX,
  withPinLabel,
  withStepBack,
} from "./shelf";
import type {
  ImageItem,
  OpEnv,
  ShelfDoc,
  ShelfItem,
  ShelfOp,
  MainOp,
  Removed,
} from "./shelf";

const uuid = (n: number) =>
  `3f1c2b9e-4a7d-4e21-9b0c-5d8e6f7a1b${String(n).padStart(2, "0")}`;

const env = (): OpEnv => {
  let next = 10;

  return {
    newItemId: () => ItemIdSchema.parse(uuid((next += 1))),
    newSectionId: () => SectionIdSchema.parse(uuid((next += 1))),
    now: () => new Date("2026-10-22T10:00:00.000Z"),
  };
};

const INBOX = SectionIdSchema.parse(uuid(1));

const never = (): never => {
  throw new Error("missing");
};

/** What Copy gives for a text item, null for any other. */
const copiedText = (item: ShelfItem | undefined) =>
  item?.kind === "text" ? copiedNote(item) : null;

/** The ids in fixtures/shelf-v3.json. */
const uuid8 = (n: number) => `8c1d2e3f-4a5b-4c6d-8e7f-90a1b2c3d${n}`;

interface Applied {
  readonly doc: ShelfDoc;
  readonly pending: readonly Removed[];
  readonly discarded: number;
}

const apply = (
  doc: ShelfDoc,
  ops: readonly (ShelfOp | MainOp)[],
  e = env()
): Applied => {
  let current = doc;
  let pending: readonly Removed[] = [];
  let discarded = 0;

  // Keeps the undo list as the shelf controller does (src/main/shelf-controller.ts).
  for (const op of ops) {
    const result = applyOp(current, op, e, pending);

    current = result.doc;
    discarded += result.discarded.length;

    if (op.type === "undoRemove") {
      const restored = op.id ?? pending.at(-1)?.item.id;

      pending = pending.filter((removed) => removed.item.id !== restored);
    } else if (result.removed !== null) {
      pending = [...pending, result.removed].slice(-UNDO_MAX);
    }
  }

  return { discarded, doc: current, pending };
};

describe(parseComposer, () => {
  it("reads a single # line as a section and anything else as a note", () => {
    expect(parseComposer("# Prompts ")).toStrictEqual({
      kind: "section",
      name: "Prompts",
    });
    expect(parseComposer("#hashtag")).toStrictEqual({
      kind: "note",
      text: "#hashtag",
    });
    expect(parseComposer("# Title\nbody")).toStrictEqual({
      kind: "note",
      text: "# Title\nbody",
    });
    expect(parseComposer("  \n ")).toStrictEqual({ kind: "empty" });
  });
});

const tagId = (n: number) =>
  SectionIdSchema.parse(
    `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`
  );

describe(sectionTag, () => {
  const sections = [
    { id: tagId(1), name: "Work" },
    { id: tagId(2), name: "Work Stuff" },
    { id: tagId(3), name: "Ideas" },
  ];

  it("matches a trailing #Section and strips it", () => {
    expect(sectionTag("buy milk #Ideas", sections)).toStrictEqual({
      name: "Ideas",
      sectionId: tagId(3),
      text: "buy milk",
    });
  });

  it("matches case-insensitively and returns the real name", () => {
    expect(sectionTag("x #iDeAs", sections)?.name).toBe("Ideas");
  });

  it("picks the longest matching name", () => {
    expect(sectionTag("x #Work Stuff", sections)).toStrictEqual({
      name: "Work Stuff",
      sectionId: tagId(2),
      text: "x",
    });
    expect(sectionTag("x #Work", sections)?.sectionId).toBe(tagId(1));
  });

  it("needs whitespace or the start before the #", () => {
    expect(sectionTag("C#Ideas", sections)).toBeNull();
    expect(sectionTag("issue#Work", sections)).toBeNull();
  });

  it("leaves the whole-text # Name command alone", () => {
    expect(sectionTag("# Ideas", sections)).toBeNull();
    expect(sectionTag("x # Ideas", sections)).toBeNull();
  });

  it("ignores unknown names", () => {
    expect(sectionTag("x #Nope", sections)).toBeNull();
    expect(sectionTag("x #Ideas more", sections)).toBeNull();
  });

  it("only looks at the end of the last line", () => {
    expect(sectionTag("a\nb #Ideas", sections)?.text).toBe("a\nb");
    expect(sectionTag("a #Ideas\nb", sections)).toBeNull();
  });

  it("ignores trailing whitespace", () => {
    expect(sectionTag("x #Ideas  \n ", sections)?.text).toBe("x");
  });

  it("accepts tag-only text with an empty body", () => {
    expect(sectionTag("#Ideas", sections)).toStrictEqual({
      name: "Ideas",
      sectionId: tagId(3),
      text: "",
    });
  });
});

describe(applyOp, () => {
  const start = emptyShelf(INBOX);

  it("adds notes to the active section and keeps the document valid", () => {
    const { doc } = apply(start, [
      { text: "Ask about the discount", type: "compose" },
    ]);

    expect(doc.items).toMatchObject([
      {
        done: false,
        kind: "text",
        sectionId: INBOX,
        text: "Ask about the discount",
        via: "typed",
      },
    ]);
    expect(ShelfDocSchema.safeParse(doc).success).toBeTruthy();
  });

  it("makes a section active, reusing one with the same name", () => {
    const { doc } = apply(start, [
      { text: "# Prompts", type: "compose" },
      { text: "Summarise this thread", type: "compose" },
      { text: "# inbox", type: "compose" },
    ]);

    expect(doc.sections.map((section) => section.name)).toStrictEqual([
      "Inbox",
      "Prompts",
    ]);
    expect(doc.activeSectionId).toBe(INBOX);
    expect(doc.items[0]?.sectionId).toBe(doc.sections[1]?.id);
  });

  it("puts back the last deletion, or any recent one asked for", () => {
    const added = apply(start, [
      { text: "one", type: "compose" },
      { text: "two", type: "compose" },
      { text: "three", type: "compose" },
    ]).doc;

    const [first, second] = added.items;

    if (first === undefined || second === undefined) {
      throw new Error("missing items");
    }

    const undone = apply(added, [
      { id: second.id, type: "remove" },
      { type: "undoRemove" },
    ]);

    expect(undone.doc.items.map((item) => item.id)).toStrictEqual(
      added.items.map((item) => item.id)
    );

    const twice = apply(added, [
      { id: first.id, type: "remove" },
      { id: second.id, type: "remove" },
      { id: first.id, type: "undoRemove" },
    ]);

    expect(twice.discarded).toBe(0);
    expect(twice.doc.items.map((item) => item.id)).toStrictEqual([
      first.id,
      added.items[2]?.id,
    ]);
    expect(twice.pending.map((removed) => removed.item.id)).toStrictEqual([
      second.id,
    ]);
  });

  it("discards the oldest deletion for good past the undo limit", () => {
    const many = apply(
      start,
      Array.from({ length: UNDO_MAX + 1 }, (_, n) => ({
        text: `note ${n}`,
        type: "compose" as const,
      }))
    ).doc;

    const removedAll = apply(
      many,
      many.items.map((item) => ({ id: item.id, type: "remove" as const }))
    );

    expect(removedAll.discarded).toBe(1);
    expect(removedAll.pending).toHaveLength(UNDO_MAX);
  });

  it("toggles done and clears done items of the active section only", () => {
    const e = env();

    const filled = apply(
      start,
      [
        { text: "a", type: "compose" },
        { text: "# Later", type: "compose" },
        { text: "b", type: "compose" },
      ],
      e
    ).doc;

    const [a, b] = filled.items;

    if (a === undefined || b === undefined) {
      throw new Error("missing items");
    }

    const cleared = apply(
      filled,
      [
        { id: a.id, type: "toggleDone" },
        { id: b.id, type: "toggleDone" },
        { type: "clearDone" },
      ],
      e
    );

    expect(activeItems(cleared.doc).map((item) => item.id)).toStrictEqual([
      a.id,
    ]);
    expect(archivedItems(cleared.doc).map((item) => item.id)).toStrictEqual([
      b.id,
    ]);
    expect(cleared.discarded).toBe(0);
  });

  it("adds images with an optional pin and edits their note", () => {
    const image = {
      file: `${uuid(50)}.png`,
      heightPx: 600,
      pixelsPerDip: 2,
      widthPx: 960,
    };

    const { doc } = apply(start, [
      {
        image,
        pins: [{ x: 480, y: 300 }],
        source: "Built-in Retina Display",
        context: null,
        type: "addImage",
        via: "pin",
      },
    ]);

    const [item] = doc.items;

    expect(item).toMatchObject({
      kind: "image",
      note: "",
      pins: [{ x: 480, y: 300 }],
      via: "pin",
    });

    if (item === undefined) {
      throw new Error("missing item");
    }

    expect(
      apply(doc, [
        { id: item.id, note: "Total ignores the discount", type: "editNote" },
      ]).doc.items[0]
    ).toMatchObject({
      note: "Total ignores the discount",
    });
  });

  it("adds text with a description and target section, falling back to activeSectionId for unknown sections", () => {
    const e = env();

    const withLater = apply(
      start,
      [{ name: "Later", type: "addSection" }],
      e
    ).doc;

    const laterId = withLater.sections[1]?.id;
    const unknownId = SectionIdSchema.parse(uuid(99));

    if (laterId === undefined) {
      throw new Error("missing Later section");
    }

    const { doc } = apply(
      withLater,
      [
        {
          context: null,
          description: "  Check pricing tier  ",
          html: null,
          sectionId: INBOX,
          text: "Selected quote",
          type: "addText",
          via: "selection",
        },
        {
          context: null,
          description: "  Ignored unknown section  ",
          html: null,
          sectionId: unknownId,
          text: "Falls back to active",
          type: "addText",
          via: "selection",
        },
      ],
      e
    );

    expect(doc.items[0]).toMatchObject({
      description: "Check pricing tier",
      kind: "text",
      sectionId: INBOX,
      text: "Selected quote",
      via: "selection",
    });
    expect(doc.items[1]).toMatchObject({
      description: "Ignored unknown section",
      kind: "text",
      sectionId: laterId,
      text: "Falls back to active",
    });
  });

  it("adds images with a note and target section, falling back to activeSectionId for unknown sections", () => {
    const e = env();

    const withLater = apply(
      start,
      [{ name: "Later", type: "addSection" }],
      e
    ).doc;

    const laterId = withLater.sections[1]?.id;
    const unknownId = SectionIdSchema.parse(uuid(99));

    if (laterId === undefined) {
      throw new Error("missing Later section");
    }

    const image = {
      file: `${uuid(51)}.png`,
      heightPx: 400,
      pixelsPerDip: 1,
      widthPx: 600,
    };

    const { doc } = apply(
      withLater,
      [
        {
          context: null,
          image,
          note: "  Layout spacing bug  ",
          pins: [],
          sectionId: INBOX,
          source: null,
          type: "addImage",
          via: "screenshot",
        },
        {
          context: null,
          image,
          note: "  Fallback section  ",
          pins: [],
          sectionId: unknownId,
          source: null,
          type: "addImage",
          via: "screenshot",
        },
      ],
      e
    );

    expect(doc.items[0]).toMatchObject({
      kind: "image",
      note: "Layout spacing bug",
      sectionId: INBOX,
      via: "screenshot",
    });
    expect(doc.items[1]).toMatchObject({
      kind: "image",
      note: "Fallback section",
      sectionId: laterId,
      via: "screenshot",
    });
  });

  it("ignores a blank selection and edits that target the wrong kind", () => {
    expect(
      apply(start, [
        {
          context: null,
          html: null,
          text: "   ",
          type: "addText",
          via: "selection",
        },
      ]).doc.items
    ).toHaveLength(0);
  });

  it("keeps a note on an attached file", () => {
    const { doc } = apply(start, [
      {
        context: null,
        file: { bytes: 19, name: "Report.txt", stored: `${uuid(60)}.txt` },
        type: "addFile",
      },
    ]);

    const id = doc.items[0]?.id;

    if (id === undefined) {
      throw new Error("missing item");
    }

    const edited = apply(doc, [
      { id, note: "Numbers for Friday", type: "editNote" },
    ]).doc;

    expect(edited.items[0]).toMatchObject({
      kind: "file",
      note: "Numbers for Friday",
    });
    expect(ShelfDocSchema.safeParse(edited).success).toBeTruthy();
  });

  it("replaces an image in place and discards the old file", () => {
    const image = {
      file: `${uuid(50)}.png`,
      heightPx: 600,
      pixelsPerDip: 2,
      widthPx: 960,
    };

    const { doc } = apply(start, [
      {
        context: null,
        image,
        pins: [{ x: 480, y: 300 }],
        source: null,
        type: "addImage",
        via: "pin",
      },
      {
        context: null,
        html: null,
        text: "after",
        type: "addText",
        via: "typed",
      },
    ]);

    const [first] = doc.items;

    if (first === undefined) {
      throw new Error("missing item");
    }

    const annotated = { ...image, file: `${uuid(51)}.png` };

    const result = applyOp(
      doc,
      { id: first.id, image: annotated, type: "replaceImage" },
      env(),
      []
    );

    expect(result.doc.items.map((item) => item.id)).toStrictEqual(
      doc.items.map((item) => item.id)
    );
    expect(result.doc.items[0]).toMatchObject({
      image: annotated,
      pins: [{ x: 480, y: 300 }],
    });
    expect(result.discarded).toStrictEqual([first]);
    expect(
      applyOp(doc, { id: first.id, image, type: "replaceImage" }, env(), []).doc
    ).toBe(doc);
  });

  it("keeps the marks drawn into a replaced image, and drops them when the image goes back to the bare picture", () => {
    const image = {
      file: `${uuid(50)}.png`,
      heightPx: 600,
      pixelsPerDip: 2,
      widthPx: 960,
    };

    const { doc } = apply(start, [
      {
        context: null,
        image,
        pins: [],
        source: null,
        type: "addImage",
        via: "area",
      },
    ]);

    const [first] = doc.items;

    if (first === undefined) {
      throw new Error("missing item");
    }

    const annotated = { ...image, file: `${uuid(51)}.png` };
    const scene = { base: image, file: `${uuid(52)}.json` };

    const marked = applyOp(
      doc,
      { id: first.id, image: annotated, scene, type: "replaceImage" },
      env(),
      []
    );

    const bare = applyOp(
      marked.doc,
      { id: first.id, image, type: "replaceImage" },
      env(),
      []
    );

    expect({
      bare: bare.doc.items[0],
      discarded: bare.discarded.flatMap(storedFilesOf),
      marked: marked.doc.items[0],
    }).toStrictEqual({
      bare: first,
      discarded: [`${uuid(51)}.png`, `${uuid(52)}.json`, `${uuid(50)}.png`],
      marked: { ...first, image: annotated, scene },
    });
  });
});

describe(groupItems, () => {
  const e = env();

  const filled = apply(
    emptyShelf(INBOX),
    [
      { text: "Total ignores the discount", type: "compose" },
      { text: "# Later", type: "compose" },
      { text: "Check the plan picker copy", type: "compose" },
      { text: "# Empty", type: "compose" },
      { text: "# Inbox", type: "compose" },
    ],
    e
  ).doc;

  it("lists every section in order, empty ones too", () => {
    const groups = groupItems(
      { ...filled, activeSectionId: filled.sections[2]?.id ?? INBOX },
      ""
    );

    expect(
      groups.map((group) => [
        group.section.name,
        group.items.length,
        group.active,
      ])
    ).toStrictEqual([
      ["Inbox", 1, false],
      ["Later", 1, false],
      ["Empty", 0, true],
    ]);
    expect(
      groupItems(filled, "").map((group) => group.section.name)
    ).toStrictEqual(["Inbox", "Later", "Empty"]);
  });

  it("keeps only matching items and drops sections without a match", () => {
    expect(
      groupItems(filled, "PLAN copy").map((group) => [
        group.section.name,
        group.items.length,
      ])
    ).toStrictEqual([["Later", 1]]);
  });

  it("keeps the item being typed in when its words stop matching", () => {
    const typing = filled.items.find(
      (item) => item.kind === "text" && item.text.startsWith("Check")
    );

    expect(
      groupItems(filled, "discount", new Date(), typing?.id ?? null).map(
        (group) => [group.section.name, group.items.map(itemText)]
      )
    ).toStrictEqual([
      ["Inbox", ["Total ignores the discount"]],
      ["Later", ["Check the plan picker copy"]],
    ]);
  });
});

describe("selections with links", () => {
  it("keeps the links a stored shelf accepts, so it still loads", () => {
    const long = `https://example.com/?q=${"a".repeat(2100)}`;

    const { doc } = apply(emptyShelf(INBOX), [
      {
        context: null,
        html: `<a href="https://github.com/a/b/pull/1">PR</a> <a href="${long}">long</a>`,
        text: "PR long",
        type: "addText",
        via: "selection",
      },
    ]);

    const [item] = doc.items;

    expect(item?.kind === "text" ? item.links : null).toStrictEqual([
      { text: "PR", url: "https://github.com/a/b/pull/1" },
    ]);
    expect(parseShelfDocument(JSON.stringify(doc))?.items[0]).toStrictEqual(
      item
    );
  });

  it("loads an item saved with a file: page address, without the address", () => {
    const url =
      "file:///Users/levin/Design-Expo/03_Standmaterial/Anforderung.html";

    const { doc } = apply(emptyShelf(INBOX), [
      {
        context: {
          app: "Zen",
          appLink: null,
          code: null,
          title: "Anmeldung",
          url,
        },
        html: null,
        text: "Anmeldung",
        type: "addText",
        via: "selection",
      },
    ]);

    const item = parseShelfDocument(JSON.stringify(doc))?.items[0];

    expect(item?.context?.url).toBeNull();
    expect(item?.context?.app).toBe("Zen");
  });

  it("turns stored file names into one plain name on load", () => {
    const stored = `${uuid(60)}.txt`;

    const name = (raw: string): string | undefined =>
      StoredFileSchema.safeParse({ bytes: 1, name: raw, stored }).data?.name;

    expect(name("")).toBeUndefined();
    expect(
      [".", "..", "../../etc/passwd", String.raw`a\b`, "a\0b"].map(name)
    ).toStrictEqual(["File", "File", ".._.._etc_passwd", "a_b", "a_b"]);
    expect(name("Report.txt")).toBe("Report.txt");
  });

  it.each(["__init__", "  return value\n", "[endpoint]: https://example.com"])(
    "drags the selection %j out exactly as it was copied, and as the shelf shows it once edited",
    (text) => {
      const { doc } = apply(emptyShelf(INBOX), [
        { context: null, html: null, text, type: "addText", via: "selection" },
      ]);

      const [item] = doc.items;

      if (item === undefined) {
        throw new Error("missing item");
      }

      const [edited] = apply(doc, [
        { id: item.id, text: "**init** runs", type: "editText" },
      ]).doc.items;

      expect([itemText(item), itemText(edited ?? item)]).toStrictEqual([
        text,
        "init runs",
      ]);
    }
  );

  it("reads a selection a shelf kept before it knew the captured words as captured as it stands, and a typed note as typed", () => {
    const stored = (id: number, via: string) => ({
      attachments: [],
      color: null,
      context: null,
      createdAt: "2026-11-20T09:00:00.000Z",
      description: "",
      done: false,
      due: null,
      html: null,
      id: uuid(id),
      kind: "text",
      links: [],
      sectionId: INBOX,
      steps: [],
      text: "__init__",
      via,
      windows: [],
    });

    const doc = parseShelfDocument(
      JSON.stringify({
        activeSectionId: INBOX,
        items: [stored(20, "selection"), stored(21, "typed")],
        schemaVersion: 4,
        sections: [{ id: INBOX, name: "Inbox" }],
      })
    );

    const [selection, typed] = doc?.items ?? [];

    if (doc === null || selection === undefined || typed === undefined) {
      throw new Error("not read");
    }

    const [edited] = apply(doc, [
      { id: selection.id, text: "__init__ runs", type: "editText" },
    ]).doc.items;

    expect(
      [selection, typed, edited ?? selection].map((item) => itemText(item))
    ).toStrictEqual(["__init__", "init", "init runs"]);
  });

  it("saves an edited selection with no HTML beside its words, so a build that knows only `html` never pairs the copied HTML with new words, and going back to the captured words copies that HTML again", () => {
    const added = apply(emptyShelf(INBOX), [
      {
        context: null,
        html: "<b>bold</b> text",
        text: "bold text",
        type: "addText",
        via: "selection",
      },
    ]).doc;

    const id = added.items[0]?.id ?? never();

    const edited = apply(added, [
      { id, text: "bold words", type: "editText" },
    ]).doc;

    // As the shelf is written to disk.
    const file = JSON.stringify(edited);

    const saved = z
      .object({ items: z.array(z.looseObject({ html: z.unknown() })) })
      .parse(JSON.parse(file));

    // An older build keeps only the fields it knows, and saves the shelf so.
    const older = parseShelfDocument(
      JSON.stringify({
        ...edited,
        items: edited.items.map((item) =>
          Object.fromEntries(
            Object.entries(item).filter(
              ([key]) => key !== "captured" && key !== "capturedHtml"
            )
          )
        ),
      })
    );

    const [back] = apply(edited, [{ id, text: "bold text", type: "editText" }])
      .doc.items;

    expect({
      back: copiedText(back),
      older: copiedText(older?.items[0]),
      saved: saved.items[0]?.html,
    }).toStrictEqual({
      back: { html: "<b>bold</b> text", text: "bold text" },
      older: { html: null, text: "bold words" },
      saved: null,
    });
  });

  it("copies an edited selection without the HTML it was copied with", () => {
    const added = apply(emptyShelf(INBOX), [
      {
        context: null,
        html: "<b>bold</b>",
        text: "bold",
        type: "addText",
        via: "selection",
      },
    ]).doc;

    const [item] = added.items;

    if (item === undefined) {
      throw new Error("missing item");
    }

    const [edited] = apply(added, [
      { id: item.id, text: "plain", type: "editText" },
    ]).doc.items;

    expect(edited?.kind === "text" ? copiedNote(edited) : null).toStrictEqual({
      html: "<p>plain</p>",
      text: "plain",
    });
  });
});

const capture = (file: string, text: string, html: string | null) => {
  const added = apply(emptyShelf(INBOX), [
    {
      context: {
        app: "Code",
        appLink: null,
        code: {
          file: `/Users/anna/p/${file}`,
          line: null,
          root: "/Users/anna/p",
        },
        title: `${file} — p`,
        url: null,
      },
      html,
      text,
      type: "addText",
      via: "selection",
    },
  ]).doc;

  const [item] = added.items;

  if (item === undefined) {
    throw new Error("missing item");
  }

  return { added, item };
};

const copiedAfter = (file: string, edit: string) => {
  const { added, item } = capture(
    file,
    "def __init__(self):\n    pass\n",
    "<span>def __init__</span>"
  );

  const [edited] = apply(added, [{ id: item.id, text: edit, type: "editText" }])
    .doc.items;

  return edited?.kind === "text" ? copiedNote(edited) : null;
};

describe("a code capture's copy", () => {
  it("copies as the code block it shows, never the editor's HTML, while its text is the captured words", () => {
    const { item } = capture(
      "recall.py",
      "def __init__(self):\n    pass\n",
      "<span>def __init__</span>"
    );

    expect(item.kind === "text" ? copiedNote(item) : null).toStrictEqual({
      html: '<pre><code class="language-py">def __init__(self):\n    pass\n</code></pre>',
      text: "def __init__(self):\n    pass\n",
    });
  });

  it("copies an edited one as the code block it shows: its words as typed in plain text, <pre><code> of its language in HTML, the same text in both", () => {
    expect([
      copiedAfter("recall.py", "def __init__(self):\n    return *a*  # <1>"),
      copiedAfter("recall.py", "call()\n"),
    ]).toStrictEqual([
      {
        html: '<pre><code class="language-py">def __init__(self):\n    return *a*  # &lt;1></code></pre>',
        text: "def __init__(self):\n    return *a*  # <1>",
      },
      {
        html: '<pre><code class="language-py">call()\n</code></pre>',
        text: "call()\n",
      },
    ]);
  });

  it("copies an edited Markdown file's selection as the Markdown the shelf shows", () => {
    expect(copiedAfter("notes.md", "__bold__ and *plain*")).toStrictEqual({
      html: "<p><strong>bold</strong> and <em>plain</em></p>",
      text: "bold and plain",
    });
  });
});

describe("sections", () => {
  const e = env();

  const filled = apply(
    emptyShelf(INBOX),
    [
      { text: "first", type: "compose" },
      { name: "Later", type: "addSection" },
      { text: "second", type: "compose" },
      { text: "third", type: "compose" },
    ],
    e
  ).doc;

  const [, later] = filled.sections;

  if (later === undefined) {
    throw new Error("missing fixture");
  }

  it("adds a section for new items, or picks the one with that name", () => {
    expect(filled.sections.map((section) => section.name)).toStrictEqual([
      "Inbox",
      "Later",
    ]);
    expect(filled.activeSectionId).toBe(later.id);
    expect(
      apply(filled, [{ name: " inbox ", type: "addSection" }], e).doc
        .activeSectionId
    ).toBe(INBOX);
  });

  it("renames a section, unless another one has the name", () => {
    expect(
      apply(
        filled,
        [{ id: later.id, name: " Soon ", type: "renameSection" }],
        e
      ).doc.sections[1]?.name
    ).toBe("Soon");
    expect(
      apply(filled, [{ id: later.id, name: "Inbox", type: "renameSection" }], e)
        .doc
    ).toStrictEqual(filled);
  });

  it("deletes a section with its items and moves new items to the first section", () => {
    const { discarded, doc } = apply(
      filled,
      [{ id: later.id, type: "removeSection" }],
      e
    );

    expect(doc.sections.map((section) => section.name)).toStrictEqual([
      "Inbox",
    ]);
    expect(
      doc.items.map((item) => item.kind === "text" && item.text)
    ).toStrictEqual(["first"]);
    expect(doc.activeSectionId).toBe(INBOX);
    expect(discarded).toBe(2);
    expect(ShelfDocSchema.safeParse(doc).success).toBeTruthy();
  });

  it("keeps the last section", () => {
    const only = emptyShelf(INBOX);

    expect(
      apply(only, [{ id: INBOX, type: "removeSection" }], e).doc
    ).toStrictEqual(only);
  });

  it("archives the checked items of the section asked for without deleting them", () => {
    const [first] = filled.items;

    if (first === undefined) {
      throw new Error("missing fixture");
    }

    const { discarded, doc } = apply(
      filled,
      [
        { id: first.id, type: "toggleDone" },
        { sectionId: INBOX, type: "clearDone" },
      ],
      e
    );

    expect(discarded).toBe(0);
    expect(activeItems(doc)).toHaveLength(2);
    expect(archivedItems(doc).map((item) => item.id)).toStrictEqual([first.id]);
    expect(archivedItems(doc)[0]?.archivedFrom).toBe("Inbox");
  });
});

describe("moveItem", () => {
  it("moves an item to the end of another section and ignores unknown sections", () => {
    const e = env();

    const filled = apply(
      emptyShelf(INBOX),
      [
        { text: "first", type: "compose" },
        { text: "# Later", type: "compose" },
        { text: "second", type: "compose" },
      ],
      e
    ).doc;

    const [first] = filled.items;
    const later = filled.sections[1]?.id;

    if (first === undefined || later === undefined) {
      throw new Error("missing fixture");
    }

    const moved = apply(
      filled,
      [{ id: first.id, sectionId: later, type: "moveItem" }],
      e
    ).doc;

    expect(moved.items.map((item) => [item.id, item.sectionId])).toStrictEqual([
      [filled.items[1]?.id, later],
      [first.id, later],
    ]);
    expect(
      apply(
        filled,
        [
          {
            id: first.id,
            sectionId: SectionIdSchema.parse(uuid(80)),
            type: "moveItem",
          },
        ],
        e
      ).doc
    ).toStrictEqual(filled);
  });
});

describe(parseShelfDocument, () => {
  // Shaped like a shelf saved by the first build testers ran.
  const firstFormat = {
    activeSectionId: uuid(1),
    items: [
      {
        createdAt: "2026-10-22T17:35:59.435Z",
        done: false,
        id: uuid(20),
        kind: "text",
        sectionId: uuid(1),
        text: "Building this little habit app\n",
        via: "selection",
      },
      {
        createdAt: "2026-10-22T17:40:00.000Z",
        done: true,
        id: uuid(21),
        image: {
          file: `${uuid(50)}.png`,
          heightPx: 600,
          pixelsPerDip: 2,
          widthPx: 960,
        },
        kind: "image",
        note: "",
        pin: { x: 480, y: 300 },
        sectionId: uuid(1),
        source: "Built-in Retina Display",
        via: "pin",
      },
    ],
    schemaVersion: 1,
    sections: [{ id: uuid(1), name: "Inbox" }],
  };

  it("upgrades the first format and keeps every item as it was", () => {
    const doc = parseShelfDocument(JSON.stringify(firstFormat));

    expect(doc?.schemaVersion).toBe(4);
    expect(doc?.items).toMatchObject([
      {
        attachments: [],
        color: null,
        context: null,
        description: "",
        due: null,
        id: uuid(20),
        steps: [],
        text: "Building this little habit app\n",
        windows: [],
      },
      {
        attachments: [],
        color: null,
        context: null,
        done: true,
        id: uuid(21),
        pins: [{ x: 480, y: 300 }],
        title: null,
      },
    ]);
    expect(ShelfDocSchema.safeParse(doc).success).toBeTruthy();
  });

  it("reads the current format as is and rejects anything else", () => {
    const current = emptyShelf(INBOX);

    expect(parseShelfDocument(JSON.stringify(current))).toStrictEqual(current);
    expect(
      parseShelfDocument(JSON.stringify({ ...firstFormat, schemaVersion: 5 }))
    ).toBeNull();
    expect(parseShelfDocument("{ not a shelf")).toBeNull();
  });

  describe("an image's kept marks (feedback round 13)", () => {
    const base = {
      file: `${uuid(50)}.png`,
      heightPx: 600,
      pixelsPerDip: 2,
      widthPx: 960,
    };

    const shelfWith = (
      fields: Partial<Pick<ImageItem, "image" | "scene">>
    ) => ({
      activeSectionId: uuid(1),
      items: [
        {
          attachments: [],
          color: null,
          context: null,
          createdAt: "2026-10-22T17:40:00.000Z",
          description: "",
          done: false,
          due: null,
          id: uuid(21),
          image: base,
          kind: "image",
          note: "",
          pins: [{ x: 480, y: 300 }],
          sectionId: uuid(1),
          source: null,
          steps: [],
          title: null,
          via: "area",
          windows: [],
          ...fields,
        },
      ],
      schemaVersion: 4,
      sections: [{ id: uuid(1), name: "Inbox" }],
    });

    it("reads an image saved before marks were kept exactly as it was, with no scene", () => {
      const old = shelfWith({});

      expect(parseShelfDocument(JSON.stringify(old))).toStrictEqual(old);
    });

    it("keeps the marks' file and the picture under them through a save and a read, and names all three files", () => {
      const kept = shelfWith({
        image: { ...base, file: `${uuid(51)}.png` },
        scene: { base, file: `${uuid(52)}.json` },
      });

      const read = parseShelfDocument(JSON.stringify(kept));
      const [item] = read?.items ?? [];

      expect({
        files: item === undefined ? [] : storedFilesOf(item),
        read,
      }).toStrictEqual({
        files: [`${uuid(51)}.png`, `${uuid(52)}.json`, `${uuid(50)}.png`],
        read: kept,
      });
    });

    it("names the marks' file of a drawing made on a blank page, which has no picture under them", () => {
      const read = parseShelfDocument(
        JSON.stringify(
          shelfWith({ scene: { base: null, file: `${uuid(52)}.json` } })
        )
      );

      const [item] = read?.items ?? [];

      expect(item === undefined ? [] : storedFilesOf(item)).toStrictEqual([
        `${uuid(50)}.png`,
        `${uuid(52)}.json`,
      ]);
    });

    it("rejects a scene whose marks are not a JSON file the app named", () => {
      expect(
        parseShelfDocument(
          JSON.stringify(
            shelfWith({ scene: { base: null, file: "../shelf.json" } })
          )
        )
      ).toBeNull();
    });
  });
});

describe(itemsAsList, () => {
  it("numbers items with their links, indenting the lines that follow", () => {
    const e = env();

    const { doc } = apply(
      emptyShelf(INBOX),
      [
        {
          context: {
            app: "Chrome",
            appLink: null,
            code: null,
            title: "Pricing",
            url: "https://example.com/pricing",
          },
          text: "Trial needs a card",
          html: null,
          type: "addText",
          via: "selection",
        },
        { text: "Ask Nina\nabout Q3", type: "compose" },
        { text: "done already", type: "compose" },
      ],
      e
    );

    const last = doc.items.at(-1);

    if (last === undefined) {
      throw new Error("missing item");
    }

    const marked = apply(doc, [{ id: last.id, type: "toggleDone" }], e).doc;

    const open = marked.items.filter((item) => !item.done);

    expect(itemsAsList(open)).toStrictEqual({
      count: 2,
      html: '<ol><li>Trial needs a card (<a href="https://example.com/pricing">https://example.com/pricing</a>)</li><li>Ask Nina<br>about Q3</li></ol>',
      text: "1. Trial needs a card (https://example.com/pricing)\n2. Ask Nina\n   about Q3",
    });
    expect(itemsAsList(marked.items).count).toBe(3);
    expect(itemTextWithLink(marked.items[0] ?? last)).toBe(
      "Trial needs a card\nhttps://example.com/pricing"
    );
  });
});

describe(listHtmlWithImage, () => {
  it("puts the picture after the list, in the HTML", () => {
    expect(
      listHtmlWithImage("<ol><li>Fix the &lt;nav&gt;</li></ol>", {
        alt: 'The "nav" bar',
        base64: "iVBORw0KGgo=",
        width: 480.4,
      })
    ).toBe(
      '<ol><li>Fix the &lt;nav&gt;</li></ol><p><img src="data:image/png;base64,iVBORw0KGgo=" width="480" alt="The &quot;nav&quot; bar"></p>'
    );
  });
});

const UNTAGGED = { color: null };

const tagged = (ops: (item: ShelfItem) => readonly ShelfOp[]) => {
  const e = env();

  const { doc } = apply(emptyShelf(INBOX), [{ text: "x", type: "compose" }], e);

  const [item] = doc.items;

  if (item === undefined) {
    throw new Error("missing item");
  }

  return apply(doc, ops(item), e).doc;
};

const setColor = (item: ShelfItem, color: string | null): ShelfOp =>
  ShelfOpSchema.parse({ color, id: item.id, type: "setColor" });

describe("setColor", () => {
  it("tags an item with a preset and clears it again", () => {
    const doc = tagged((item) => [setColor(item, "green")]);

    expect(tagOf(doc.items[0] ?? UNTAGGED)).toBe("green");
    expect(
      tagged((item) => [setColor(item, "green"), setColor(item, null)]).items[0]
        ?.color
    ).toBeNull();
  });

  it("keeps a custom colour in lowercase, with its nearest preset beside it", () => {
    const [item] = tagged((each) => [setColor(each, "#EC4899")]).items;

    expect(item?.customColor).toBe("#ec4899");
    expect(item?.color).toBe("red");
    expect(tagHex(item ?? UNTAGGED)).toBe("#ec4899");
  });

  it("drops a custom colour for a preset or for none", () => {
    const [preset] = tagged((item) => [
      setColor(item, "#14b8a6"),
      setColor(item, "blue"),
    ]).items;

    const [none] = tagged((item) => [
      setColor(item, "#14b8a6"),
      setColor(item, null),
    ]).items;

    expect(preset).not.toHaveProperty("customColor");
    expect(tagOf(preset ?? UNTAGGED)).toBe("blue");
    expect(none).not.toHaveProperty("customColor");
    expect(tagOf(none ?? UNTAGGED)).toBeNull();
  });

  it("gives colours with little colour in them grey", () => {
    expect(
      ["#000000", "#ffffff", "#808080"].map((hex) =>
        nearestPreset(HexColorSchema.parse(hex))
      )
    ).toStrictEqual(["gray", "gray", "gray"]);
  });

  it("rejects a colour that is neither a preset nor #rrggbb", () => {
    expect(
      ShelfOpSchema.safeParse({ color: "#abc", id: uuid(1), type: "setColor" })
        .success
    ).toBeFalsy();
  });

  it("reads a custom colour back, and a build without them shows its preset", () => {
    const doc = tagged((item) => [setColor(item, "#14b8a6")]);
    const saved = JSON.stringify(doc);

    expect(parseShelfDocument(saved)).toStrictEqual(doc);

    // What a build without custom colours writes back: the key it doesn't know is gone.
    const olderCopy = JSON.stringify({
      ...doc,
      items: doc.items.map(({ customColor: _dropped, ...item }) => item),
    });

    const [item] = parseShelfDocument(olderCopy)?.items ?? [];

    expect(item?.color).toBe("green");
    expect(tagOf(item ?? UNTAGGED)).toBe("green");
  });
});

const step = (n: number, done = false) => ({
  done,
  id: `3f1c2b9e-4a7d-4e21-9b0c-5d8e6f7a1d${String(n).padStart(2, "0")}`,
  text: `Step ${n}`,
});

describe(withStepBack, () => {
  it("puts a removed step back where it was, keeping ticks made since", () => {
    const now = [step(1, true), step(3)];

    expect(withStepBack(now, { index: 1, step: step(2) })).toStrictEqual([
      step(1, true),
      step(2),
      step(3),
    ]);
  });

  it("puts it at the end when the list has since got shorter", () => {
    expect(withStepBack([step(1)], { index: 4, step: step(5) })).toStrictEqual([
      step(1),
      step(5),
    ]);
  });

  it("does nothing when the step is already back", () => {
    expect(
      withStepBack([step(1), step(2)], { index: 0, step: step(2) })
    ).toStrictEqual([step(1), step(2)]);
  });
});

describe(withPinLabel, () => {
  it("changes only that pin's label, keeping where every pin is", () => {
    const pins = [
      { label: "Title", x: 10, y: 20 },
      { x: 30, y: 40 },
    ];

    expect(withPinLabel(pins, 1, "Error text")).toStrictEqual([
      { label: "Title", x: 10, y: 20 },
      { label: "Error text", x: 30, y: 40 },
    ]);
  });

  it("leaves the pins alone when that pin is gone", () => {
    expect(withPinLabel([{ x: 1, y: 2 }], 3, "Gone")).toStrictEqual([
      { x: 1, y: 2 },
    ]);
  });
});

describe(fitText, () => {
  it("keeps text that fits", () => {
    expect(fitText("Quote", 5)).toBe("Quote");
  });

  it("cuts longer text to the limit, ending in an ellipsis", () => {
    expect(fitText("Quotes", 5)).toBe("Quot…");
  });
});

const pictureAt = (n: number) => ({
  file: `${uuid(n)}.png`,
  heightPx: 600,
  pixelsPerDip: 2,
  widthPx: 960,
});

const attachedImage = (
  n: number,
  fields: Partial<z.input<typeof AttachedImageSchema>> = {}
) => ({
  addedAt: "2026-11-20T10:00:00.000Z",
  id: uuid(n),
  image: pictureAt(n + 1),
  kind: "image",
  name: "Screenshot 2026-11-20 at 10.00.00",
  pins: [],
  ...fields,
});

const attachedFile = (n: number, stored = `${uuid(n + 1)}.pdf`) => ({
  addedAt: "2026-11-20T10:01:00.000Z",
  file: { bytes: 2048, name: "Quote.pdf", stored },
  id: uuid(n),
  kind: "file",
});

const shelfWithAttachments = (attachments: readonly unknown[]) =>
  JSON.stringify({
    activeSectionId: uuid(1),
    items: [
      {
        attachments,
        color: null,
        context: null,
        createdAt: "2026-11-20T09:00:00.000Z",
        description: "",
        done: false,
        due: null,
        captured: null,
        html: null,
        id: uuid(20),
        kind: "text",
        links: [],
        sectionId: uuid(1),
        steps: [],
        text: "Chairs",
        via: "typed",
        windows: [],
      },
    ],
    schemaVersion: 4,
    sections: [{ id: uuid(1), name: "Inbox" }],
  });

describe("attachments on an item (format 4)", () => {
  /** A shelf as a version 3 build wrote it: every field spelled out, pretty-printed. */
  const v3Text = `${JSON.stringify(v3, null, 2)}\n`;

  it("reads a version 3 shelf as version 4, every item as it was with an empty attachment list", () => {
    const doc = parseShelfDocument(v3Text);

    expect(doc).toStrictEqual({
      ...v3,
      items: v3.items.map((item) => {
        const read = {
          ...item,
          attachments: [],
          context:
            item.context === null ? null : { ...item.context, code: null },
        };

        // A selection a version 3 build kept reads as captured as it stands.
        return item.kind === "text"
          ? {
              ...read,
              captured: item.via === "selection" ? item.text : null,
            }
          : read;
      }),
      schemaVersion: 4,
    });
    expect(doc === null ? [] : doc.items.map(storedFilesOf)).toStrictEqual([
      [`${uuid8(501)}.png`],
      [`${uuid8(502)}.png`, `${uuid8(504)}.json`, `${uuid8(503)}.png`],
      [`${uuid8(505)}.png`],
      [`${uuid8(506)}.png`, `${uuid8(507)}.json`],
      [`${uuid8(508)}.pdf`],
      [],
    ]);
  });

  it("reads a version 3 shelf with archived items as the current version, each still archived with its date, its section name and its colour", () => {
    const doc = parseShelfDocument(`${JSON.stringify(v3Archived, null, 2)}\n`);

    expect(doc).toStrictEqual({
      ...v3Archived,
      items: v3Archived.items.map((item) =>
        item.kind === "text"
          ? { ...item, attachments: [], captured: null }
          : { ...item, attachments: [] }
      ),
      schemaVersion: 4,
    });
    expect(
      doc === null
        ? []
        : archivedItems(doc).map((item) => [
            item.archivedAt,
            item.archivedFrom,
            item.archivedSectionGone ?? false,
            item.customColor ?? null,
          ])
    ).toStrictEqual([
      ["2026-11-20T16:05:00.000Z", "Work", false, "#e53e3e"],
      ["2026-11-21T09:00:00.000Z", "Inbox", false, null],
      ["2026-11-19T17:45:00.000Z", "Old project", true, null],
    ]);
  });

  it("reads what it saves back the same", () => {
    const doc = parseShelfDocument(v3Text);

    expect(parseShelfDocument(JSON.stringify(doc, null, 2))).toStrictEqual(doc);
  });

  it("keeps pictures, drawings and files attached to an item, and names every file they keep", () => {
    const text = shelfWithAttachments([
      attachedImage(30, {
        pins: [{ label: "Too close", x: 10, y: 20 }],
        scene: { base: pictureAt(32), file: `${uuid(33)}.json` },
      }),
      attachedImage(40, {
        name: "Drawing",
        scene: { base: null, file: `${uuid(42)}.json` },
      }),
      attachedFile(50),
    ]);

    const doc = parseShelfDocument(text);
    const [item] = doc?.items ?? [];

    expect(doc).toStrictEqual(JSON.parse(text));
    expect(item === undefined ? [] : storedFilesOf(item)).toStrictEqual([
      `${uuid(31)}.png`,
      `${uuid(33)}.json`,
      `${uuid(32)}.png`,
      `${uuid(41)}.png`,
      `${uuid(42)}.json`,
      `${uuid(51)}.pdf`,
    ]);
  });

  it(`holds at most ${ATTACHMENTS_MAX}, each id once, and only files the app named`, () => {
    const full = Array.from({ length: ATTACHMENTS_MAX }, (_, at) =>
      attachedFile(30 + at * 2)
    );

    expect(parseShelfDocument(shelfWithAttachments(full))).not.toBeNull();
    expect(
      parseShelfDocument(shelfWithAttachments([...full, attachedFile(80)]))
    ).toBeNull();
    expect(
      parseShelfDocument(
        shelfWithAttachments([attachedFile(30), attachedFile(30)])
      )
    ).toBeNull();
    expect(
      parseShelfDocument(
        shelfWithAttachments([attachedFile(30, "../shelf.json")])
      )
    ).toBeNull();
    expect(
      parseShelfDocument(
        shelfWithAttachments([
          attachedImage(30, { image: { ...pictureAt(31), file: "a.png" } }),
        ])
      )
    ).toBeNull();
  });
});

const fileAt = (n: number) => AttachmentSchema.parse(attachedFile(n));
const imageAt = (n: number) => AttachmentSchema.parse(attachedImage(n));

const idsOf = (doc: ShelfDoc) =>
  doc.items.flatMap((item) => item.attachments.map((a) => a.id));

/** A shelf with one note holding these attachments, and that note's id. */
const noteWith = (attachments: readonly ReturnType<typeof fileAt>[]) => {
  const { doc } = apply(emptyShelf(INBOX), [
    { text: "Chairs", type: "compose" },
  ]);

  const [note] = doc.items;

  if (note === undefined) {
    throw new Error("no note");
  }

  const attached = applyOp(
    doc,
    { attachments, id: note.id, type: "attach" },
    env(),
    []
  ).doc;

  return { doc: attached, id: note.id };
};

describe("attachment operations", () => {
  it(`attaches in order, each id once, up to ${ATTACHMENTS_MAX}, and changes nothing when none fits`, () => {
    const ten = Array.from({ length: 10 }, (_, at) => fileAt(30 + at * 2));
    const { doc, id } = noteWith(ten);
    const [a, b, c] = [fileAt(60), fileAt(62), fileAt(64)];

    const full = applyOp(
      doc,
      { attachments: [a, a, ten[0] ?? a, b, c], id, type: "attach" },
      env(),
      []
    ).doc;

    const again = applyOp(
      full,
      { attachments: [fileAt(66)], id, type: "attach" },
      env(),
      []
    );

    expect(idsOf(full)).toStrictEqual([...ten, a, b].map((x) => x.id));
    expect(ShelfDocSchema.safeParse(full).success).toBeTruthy();
    expect(again.doc).toBe(full);
  });

  it("puts a removed attachment back where it was, once", () => {
    const [a, b, c] = [fileAt(30), imageAt(32), fileAt(34)];
    const { doc, id } = noteWith([a, b, c]);

    const removed = applyOp(
      doc,
      { attachmentId: b.id, id, type: "removeAttachment" },
      env(),
      []
    );

    const back = applyOp(
      removed.doc,
      { attachment: b, id, index: 1, type: "insertAttachment" },
      env(),
      []
    ).doc;

    const twice = applyOp(
      back,
      { attachment: b, id, index: 0, type: "insertAttachment" },
      env(),
      []
    );

    expect({
      back: idsOf(back),
      discarded: removed.discarded,
      removed: idsOf(removed.doc),
      twice: twice.doc,
    }).toStrictEqual({
      back: [a.id, b.id, c.id],
      discarded: [],
      removed: [a.id, c.id],
      twice: back,
    });
  });

  it("brings a deleted item back with its attachments, and discards their files with it past the undo limit", () => {
    const { doc, id } = noteWith([imageAt(30), fileAt(32)]);

    const restored = apply(doc, [
      { id, type: "remove" },
      { type: "undoRemove" },
    ]);

    const pending: Removed[] = Array.from({ length: UNDO_MAX }, () => ({
      index: 0,
      item: doc.items[0] ?? never(),
    }));

    const notes = apply(doc, [{ text: "Other", type: "compose" }]).doc;
    const other = notes.items[1]?.id ?? never();

    const past = applyOp(notes, { id: other, type: "remove" }, env(), pending);

    expect({
      discarded: past.discarded.flatMap(storedFilesOf),
      restored: restored.doc.items[0]?.attachments,
    }).toStrictEqual({
      discarded: [`${uuid(31)}.png`, `${uuid(33)}.pdf`],
      restored: doc.items[0]?.attachments,
    });
    expect(idsOf(restored.doc)).toStrictEqual([uuid(30), uuid(32)]);
  });

  it("replaces an attached picture in place, keeping its name and pins, and lets the old files go", () => {
    const pinned = AttachedImageSchema.parse(
      attachedImage(30, {
        pins: [{ label: "Here", x: 5, y: 5 }],
        scene: { base: pictureAt(32), file: `${uuid(33)}.json` },
      })
    );

    const { doc, id } = noteWith([pinned, fileAt(40)]);

    const replaced = applyOp(
      doc,
      {
        attachmentId: pinned.id,
        id,
        image: pictureAt(34),
        type: "replaceAttachmentImage",
      },
      env(),
      []
    );

    const kept = new Set(replaced.doc.items.flatMap(storedFilesOf));

    expect({
      attachment: replaced.doc.items[0]?.attachments[0],
      goes: replaced.discarded
        .flatMap(storedFilesOf)
        .filter((file) => !kept.has(file)),
    }).toStrictEqual({
      attachment: {
        addedAt: pinned.addedAt,
        id: pinned.id,
        image: pictureAt(34),
        kind: "image",
        name: pinned.name,
        pins: [{ label: "Here", x: 5, y: 5 }],
      },
      goes: [`${uuid(31)}.png`, `${uuid(33)}.json`, `${uuid(32)}.png`],
    });
  });

  it("keeps an attached picture's pins on it, clamped to its size, and leaves files alone", () => {
    const picture = imageAt(30);
    const file = fileAt(32);
    const { doc, id } = noteWith([picture, file]);

    const pinned = apply(doc, [
      {
        attachmentId: picture.id,
        id,
        pins: [{ label: "  Corner  ", x: 5000, y: -3 }],
        type: "setAttachmentPins",
      },
      {
        attachmentId: file.id,
        id,
        pins: [{ x: 1, y: 1 }],
        type: "setAttachmentPins",
      },
    ]).doc;

    expect(pinned.items[0]?.attachments).toStrictEqual([
      { ...picture, pins: [{ label: "Corner", x: 959, y: 0 }] },
      file,
    ]);
  });
});

/** A context from Code holding this file and project folder, as the system would report it. */
const codeContext = (file: string, root: string | null) => ({
  app: "Code",
  appLink: null,
  code: { file, line: null, root },
  title: "a.ts — proj",
  url: null,
});

describe("where in the code an item came from", () => {
  it("reads a version 4 shelf saved before it with no place in the code", () => {
    const savedBefore = {
      ...v3,
      items: v3.items.map((item) => ({ ...item, attachments: [] })),
      schemaVersion: 4,
    };

    const doc = parseShelfDocument(JSON.stringify(savedBefore));

    expect(doc?.schemaVersion).toBe(4);
    expect(doc?.items.map((item) => item.context?.code)).toStrictEqual(
      v3.items.map((item) => (item.context === null ? undefined : null))
    );
  });

  it("keeps a file and the project folder it sits in", () => {
    const context = codeContext(
      "/Users/anna/dev/proj/src/a.ts",
      "/Users/anna/dev/proj"
    );

    expect(ContextSchema.parse(context).code).toStrictEqual(context.code);
  });

  it.each([
    ["a folder elsewhere", "/Users/anna/dev/other"],
    ["a folder whose name only starts the same", "/Users/anna/dev/pro"],
    ["the file itself", "/Users/anna/dev/proj/src/a.ts"],
  ])("refuses %s as the project", (_, root) => {
    expect(
      CodePlaceSchema.safeParse(
        codeContext("/Users/anna/dev/proj/src/a.ts", root).code
      ).success
    ).toBeFalsy();
  });

  it("refuses a path longer than the shelf keeps", () => {
    const file = `/${"a".repeat(4096)}`;

    expect(file).toHaveLength(4097);
    expect(
      CodePlaceSchema.safeParse(codeContext(file, null).code).success
    ).toBeFalsy();
  });

  it.each([
    ["a file that is no whole path", "src/a.ts", null],
    [
      "a file that steps out of its project",
      "/Users/anna/dev/proj/../other/a.ts",
      "/Users/anna/dev/proj",
    ],
    ["a file with a dot step", "/Users/anna/dev/proj/./a.ts", null],
  ])("refuses %s", (_, file, root) => {
    expect(
      CodePlaceSchema.safeParse(codeContext(file, root).code).success
    ).toBeFalsy();
  });

  it("reads an item whose place in the code is odd without that place, never without the item", () => {
    const context = codeContext("src/a.ts", "/Users/anna/dev/other");

    expect(ContextSchema.parse(context)).toStrictEqual({
      ...context,
      code: null,
    });
  });
});

/** Whether the shelf's first item still holds the words it was captured with. */
const asCaptured = (doc: ShelfDoc): boolean => {
  const [item] = doc.items;
  const place = item?.context?.code ?? null;

  return (
    item?.kind === "text" && place !== null && isCapturedText(place, item.text)
  );
};

describe("a capture's words, known again when its file is opened", () => {
  const file = "/Users/anna/dev/proj/src/a.ts";
  const start = emptyShelf(INBOX);
  // The first id env() gives.
  const id = ItemIdSchema.parse(uuid(11));

  const captured = (text: string): MainOp => ({
    context: codeContext(file, "/Users/anna/dev/proj"),
    html: null,
    text,
    type: "addText",
    via: "selection",
  });

  it("knows a capture's words for its own, in the one step that adds it", () => {
    const { doc } = apply(start, [captured("retry();")]);

    expect(asCaptured(doc)).toBeTruthy();
    expect(doc.items[0]?.context?.code).toMatchObject({ file, line: null });
  });

  it("no longer does once the words are edited, and does again when the edit is taken back", () => {
    const edited = apply(start, [
      captured("retry();"),
      { id, text: "other();", type: "editText" },
    ]);

    expect(asCaptured(edited.doc)).toBeFalsy();
    expect(
      asCaptured(
        applyOp(
          edited.doc,
          { id, text: "retry();", type: "editText" },
          env(),
          edited.pending
        ).doc
      )
    ).toBeTruthy();
  });

  it("knows a capture's words when they are as long as the shelf keeps", () => {
    const { doc } = apply(start, [captured("a".repeat(TEXT_MAX))]);

    expect(asCaptured(doc)).toBeTruthy();
  });

  it("knows no words for a capture longer than the shelf keeps, so a click looks for no line", () => {
    // The words kept are only the selection's start: the whole of it may be nowhere in the file.
    const { doc } = apply(start, [captured("a".repeat(TEXT_MAX + 5))]);

    expect(asCaptured(doc)).toBeFalsy();
    expect(doc.items[0]?.context?.code).toMatchObject({ file, line: null });
  });

  it("keeps nothing of the words but a mark that survives the shelf's own file", () => {
    const { doc } = apply(start, [captured("retry();")]);
    const read = ShelfDocSchema.parse(structuredClone(doc));

    expect(asCaptured(read)).toBeTruthy();
    expect(JSON.stringify(read.items[0]?.context)).not.toContain("retry");
  });

  it("knows no words for an item saved before the mark, or with one that reads odd", () => {
    const { doc } = apply(start, [captured("retry();")]);

    const without = (mark: string | number | undefined): ShelfDoc =>
      ShelfDocSchema.parse({
        ...doc,
        items: doc.items.map((item) => ({
          ...item,
          context: {
            ...item.context,
            code: { file, line: null, mark, root: "/Users/anna/dev/proj" },
          },
        })),
      });

    expect(asCaptured(without(undefined))).toBeFalsy();
    expect(asCaptured(without("../../etc"))).toBeFalsy();
    expect(without(42).items[0]?.context?.code).toMatchObject({ file });
  });
});

describe("a file entry's origin", () => {
  const PLAN = { bytes: 10, name: "a.pdf", stored: `${uuid(70)}.pdf` };

  const added = (origin?: string) => {
    const op: MainOp = { context: null, file: PLAN, type: "addFile" };

    return apply(emptyShelf(INBOX), [
      origin === undefined ? op : { ...op, origin },
    ]).doc;
  };

  /** A file entry as a shelf saved before origins kept it. */
  const OLD = {
    attachments: [],
    color: null,
    context: null,
    createdAt: "2026-10-22T10:00:00.000Z",
    description: "",
    done: false,
    due: null,
    file: PLAN,
    id: uuid(71),
    kind: "file",
    note: "",
    sectionId: uuid(1),
    steps: [],
    title: null,
    windows: [],
  };

  it("loads a file entry from before origins as it was", () => {
    expect(FileItemSchema.parse(OLD)).toStrictEqual(OLD);
  });

  it.each([
    "/Users/someone/Projects/a.pdf",
    "C:\\Users\\someone\\Documents\\a.pdf",
  ])("keeps the path %s was added from, through a save", (origin) => {
    const doc = added(origin);

    expect(doc.items[0]).toMatchObject({ kind: "file", origin });
    expect(parseShelfDocument(JSON.stringify(doc))?.items[0]).toStrictEqual(
      doc.items[0]
    );
  });

  it("adds no origin to a file added without one", () => {
    expect(added().items[0]).not.toHaveProperty("origin");
  });

  it.each([
    ["a relative path", "Projects/a.pdf"],
    ["a path longer than the shelf keeps", `/${"a".repeat(5000)}`],
    ["a number", 42],
  ])("drops an origin that reads odd, keeping the file: %s", (_, odd) => {
    const { origin, ...rest } = FileItemSchema.parse({ ...OLD, origin: odd });

    expect(origin).toBeUndefined();
    expect(rest).toStrictEqual(OLD);
  });

  it("is found by the folder it came from, never by the home folder's own parts", () => {
    const doc = added("/Users/someone/Projects/Office move/a.pdf");
    const home = "/Users/someone";

    const found = (query: string) =>
      groupItems(doc, query, new Date(), null, home).flatMap(
        (group) => group.items
      ).length;

    expect([
      found("office move"),
      found("~/projects"),
      found("someone"),
      found("users"),
    ]).toStrictEqual([1, 1, 0, 0]);
  });

  it("is found in the Archive by the folder it came from, never by the home folder's own parts", () => {
    const shelf = added("/Users/someone/Projects/Office move/a.pdf");
    const [file] = shelf.items;

    const doc =
      file === undefined
        ? shelf
        : apply(shelf, [{ ids: [file.id], type: "archive" }]).doc;

    const home = "/Users/someone";
    const now = new Date();

    const found = (query: string) => [
      filterArchivedItems(doc, query, now, home).length,
      countArchivedMatches(doc, query, now, home),
    ];

    expect([
      found("office move"),
      found("~/projects"),
      found("someone"),
      found("users"),
    ]).toStrictEqual([
      [1, 1],
      [1, 1],
      [0, 0],
      [0, 0],
    ]);
  });
});

describe(itemSourceText, () => {
  it("copies the whole window title, the app and the address, once each", () => {
    const item: ShelfItem = {
      ...NO_META,
      captured: null,
      color: null,
      context: null,
      createdAt: "2026-10-22T10:00:00.000Z",
      done: false,
      html: null,
      id: ItemIdSchema.parse(uuid(10)),
      kind: "text",
      links: [],
      sectionId: INBOX,
      text: "Some words",
      via: "typed",
    };

    expect(
      itemSourceText({
        ...item,
        context: {
          app: "Safari",
          appLink: null,
          code: null,
          title: "Fix flaky upload test · Pull Request #482 · inset/shelf",
          url: "https://github.com/inset/shelf/pull/482",
        },
      })
    ).toBe(
      "Fix flaky upload test · Pull Request #482 · inset/shelf\nSafari\nhttps://github.com/inset/shelf/pull/482"
    );
    expect(
      itemSourceText({
        ...item,
        context: {
          app: "Finder",
          appLink: null,
          code: null,
          title: "Finder",
          url: null,
        },
      })
    ).toBe("Finder");
    expect(itemSourceText({ ...item, context: null })).toBe("");
  });
});

describe("archive", () => {
  it("hides archived items from active sections and groupItems while keeping done state", () => {
    const e = env();

    const filled = apply(
      emptyShelf(INBOX),
      [
        { text: "Keep me", type: "compose" },
        { text: "Archive me", type: "compose" },
      ],
      e
    ).doc;

    const [keep, toArchive] = filled.items;

    if (keep === undefined || toArchive === undefined) {
      throw new Error("missing items");
    }

    const { discarded, doc } = apply(
      filled,
      [{ ids: [toArchive.id], type: "archive" }],
      e
    );

    expect(discarded).toBe(0);
    expect(itemsInSection(doc, INBOX).map((item) => item.id)).toStrictEqual([
      keep.id,
    ]);
    expect(
      groupItems(doc, "").flatMap((g) => g.items.map((item) => item.id))
    ).toStrictEqual([keep.id]);

    const [archived] = archivedItems(doc);

    expect(archived).toMatchObject({
      archivedFrom: "Inbox",
      done: false,
      id: toArchive.id,
    });
    expect(archived?.archivedAt).toBeDefined();
  });

  it("restores archived items back to their original section while it still exists", () => {
    const e = env();

    const filled = apply(
      emptyShelf(INBOX),
      [
        { text: "# Work", type: "compose" },
        { text: "Archived work item", type: "compose" },
      ],
      e
    ).doc;

    const [, workSection] = filled.sections;
    const [archivedWork] = filled.items;

    if (workSection === undefined || archivedWork === undefined) {
      throw new Error("missing fixture");
    }

    const restored = apply(
      filled,
      [
        { ids: [archivedWork.id], type: "archive" },
        { ids: [archivedWork.id], type: "unarchive" },
      ],
      e
    ).doc;

    const backInWork = restored.items.find(
      (item) => item.id === archivedWork.id
    );

    expect(backInWork?.sectionId).toBe(workSection.id);
    expect(backInWork?.archivedAt).toBeUndefined();
  });

  it("preserves archived items when their section is deleted and falls back on restore", () => {
    const e = env();

    const filled = apply(
      emptyShelf(INBOX),
      [
        { text: "# Work", type: "compose" },
        { text: "Active work item", type: "compose" },
        { text: "Archived work item", type: "compose" },
      ],
      e
    ).doc;

    const [, workSection] = filled.sections;
    const [activeWork, archivedWork] = filled.items;

    if (
      workSection === undefined ||
      activeWork === undefined ||
      archivedWork === undefined
    ) {
      throw new Error("missing fixture");
    }

    const renamedAndDeleted = apply(
      filled,
      [
        { ids: [archivedWork.id], type: "archive" },
        { id: workSection.id, name: "Client Work", type: "renameSection" },
        { id: workSection.id, type: "removeSection" },
      ],
      e
    );

    expect(renamedAndDeleted.discarded).toBe(1);
    expect(activeItems(renamedAndDeleted.doc)).toHaveLength(0);

    const [survivor] = archivedItems(renamedAndDeleted.doc);

    expect(
      survivor === undefined
        ? null
        : archivedSectionName(survivor, renamedAndDeleted.doc.sections)
    ).toBe("Client Work");
    expect(
      parseShelfDocument(JSON.stringify(renamedAndDeleted.doc))
    ).not.toBeNull();

    const restoredToFallback = apply(
      renamedAndDeleted.doc,
      [{ ids: [archivedWork.id], type: "unarchive" }],
      e
    ).doc;

    const backInInbox = restoredToFallback.items.find(
      (item) => item.id === archivedWork.id
    );

    expect(
      backInInbox !== undefined &&
        backInInbox.sectionId === INBOX &&
        !isArchived(backInInbox)
    ).toBeTruthy();
  });

  it("keeps every item in an existing section when an archived item's section is deleted", () => {
    const e = env();

    const filled = apply(
      emptyShelf(INBOX),
      [
        { text: "# Later", type: "compose" },
        { text: "# Work", type: "compose" },
        { text: "Archived work item", type: "compose" },
      ],
      e
    ).doc;

    const [, later, work] = filled.sections;
    const [archived] = filled.items;

    if (later === undefined || work === undefined || archived === undefined) {
      throw new Error("missing fixture");
    }

    const deleted = apply(
      filled,
      [
        { ids: [archived.id], type: "archive" },
        { id: work.id, type: "removeSection" },
      ],
      e
    ).doc;

    // Earlier versions reject a shelf with an item whose section is gone, and start empty.
    const sectionIds = new Set(deleted.sections.map((section) => section.id));

    expect(
      deleted.items.every((item) => sectionIds.has(item.sectionId))
    ).toBeTruthy();

    const [kept] = archivedItems(deleted);

    expect(
      kept === undefined ? null : archivedSectionName(kept, deleted.sections)
    ).toBe("Work");

    // Restore puts it in the section active then, not the one active when its section was deleted.
    const restored = apply(
      deleted,
      [
        { id: later.id, type: "selectSection" },
        { ids: [archived.id], type: "unarchive" },
      ],
      e
    ).doc;

    const back = restored.items.find((item) => item.id === archived.id);

    expect(back?.sectionId).toBe(later.id);
    expect(back?.archivedSectionGone).toBeUndefined();
  });

  it("keeps an archived item's first section name when the section it moved to is deleted too", () => {
    const e = env();

    const filled = apply(
      emptyShelf(INBOX),
      [
        { text: "# Later", type: "compose" },
        { text: "# Work", type: "compose" },
        { text: "Work note", type: "compose" },
      ],
      e
    ).doc;

    const [, later, work] = filled.sections;
    const [note] = filled.items;

    if (later === undefined || work === undefined || note === undefined) {
      throw new Error("missing fixture");
    }

    const deleted = apply(
      filled,
      [
        { ids: [note.id], type: "archive" },
        { id: later.id, type: "selectSection" },
        { id: work.id, type: "removeSection" },
        { id: later.id, type: "removeSection" },
      ],
      e
    ).doc;

    const kept = deleted.items.find((item) => item.id === note.id);
    const sectionIds = new Set(deleted.sections.map((section) => section.id));

    expect(
      kept === undefined ? null : archivedSectionName(kept, deleted.sections)
    ).toBe("Work");
    expect(kept !== undefined && sectionIds.has(kept.sectionId)).toBeTruthy();
  });

  it("undoes a restore with the item's archive date and section as they were", () => {
    const e = env();

    const filled = apply(
      emptyShelf(INBOX),
      [
        { text: "# Work", type: "compose" },
        { text: "Old note", type: "compose" },
      ],
      e
    ).doc;

    const [, work] = filled.sections;
    const [note] = filled.items;

    if (work === undefined || note === undefined) {
      throw new Error("missing fixture");
    }

    const archived = apply(
      filled,
      [{ ids: [note.id], type: "archive" }],
      e
    ).doc;

    const states = archivedStates(archived, [note.id]);

    const later = {
      ...e,
      now: () => new Date("2026-11-30T10:00:00.000Z"),
    };

    const undone = apply(
      archived,
      [
        { ids: [note.id], type: "unarchive" },
        { items: [...states], type: "rearchive" },
      ],
      later
    ).doc;

    const back = undone.items.find((item) => item.id === note.id);

    expect(back?.archivedAt).toBe("2026-10-22T10:00:00.000Z");
    expect(back?.sectionId).toBe(work.id);
    expect(
      back === undefined ? null : archivedSectionName(back, undone.sections)
    ).toBe("Work");
  });

  it("undoes a restore of an item whose section was deleted without taking the section it went to", () => {
    const e = env();

    const filled = apply(
      emptyShelf(INBOX),
      [
        { text: "# Temp", type: "compose" },
        { text: "Orphan", type: "compose" },
      ],
      e
    ).doc;

    const [, temp] = filled.sections;
    const [orphan] = filled.items;

    if (temp === undefined || orphan === undefined) {
      throw new Error("missing fixture");
    }

    const deleted = apply(
      filled,
      [
        { ids: [orphan.id], type: "archive" },
        { id: temp.id, type: "removeSection" },
      ],
      e
    ).doc;

    const states = archivedStates(deleted, [orphan.id]);

    const undone = apply(
      deleted,
      [
        { ids: [orphan.id], type: "unarchive" },
        { items: [...states], type: "rearchive" },
      ],
      e
    ).doc;

    const back = undone.items.find((item) => item.id === orphan.id);

    expect(
      back === undefined ? null : archivedSectionName(back, undone.sections)
    ).toBe("Temp");
    expect(back?.archivedSectionGone).toBeTruthy();
  });

  it("splits long lists into batches main accepts", () => {
    const list = Array.from({ length: ITEM_IDS_MAX + 1 }, (_, n) => n);

    expect(idBatches(list).map((batch) => batch.length)).toStrictEqual([
      ITEM_IDS_MAX,
      1,
    ]);
    expect(idBatches([])).toStrictEqual([]);
  });

  it("supports deleting and undoing an archived item even if its original section was deleted", () => {
    const e = env();

    const filled = apply(
      emptyShelf(INBOX),
      [
        { text: "# Temp", type: "compose" },
        { text: "Survivor", type: "compose" },
      ],
      e
    ).doc;

    const [, tempSection] = filled.sections;
    const [survivor] = filled.items;

    if (tempSection === undefined || survivor === undefined) {
      throw new Error("missing fixture");
    }

    const orphaned = apply(
      filled,
      [
        { ids: [survivor.id], type: "archive" },
        { id: tempSection.id, type: "removeSection" },
      ],
      e
    ).doc;

    const removed = applyOp(
      orphaned,
      { id: survivor.id, type: "remove" },
      e,
      []
    );

    expect(archivedItems(removed.doc)).toHaveLength(0);
    expect(removed.removed?.item.id).toBe(survivor.id);

    const undone = applyOp(
      removed.doc,
      { id: survivor.id, type: "undoRemove" },
      e,
      removed.removed === null ? [] : [removed.removed]
    );

    expect(archivedItems(undone.doc).map((item) => item.id)).toStrictEqual([
      survivor.id,
    ]);
  });

  it("empties the archive permanently and discards attachments while keeping active items", () => {
    const e = env();

    const filled = apply(
      emptyShelf(INBOX),
      [
        { text: "Stay active", type: "compose" },
        { text: "Go away", type: "compose" },
      ],
      e
    ).doc;

    const [stay, go] = filled.items;

    if (stay === undefined || go === undefined) {
      throw new Error("missing fixture");
    }

    const archived = apply(filled, [{ ids: [go.id], type: "archive" }], e).doc;
    const emptied = apply(archived, [{ type: "emptyArchive" }], e);

    expect(emptied.discarded).toBe(1);
    expect(emptied.doc.items.map((item) => item.id)).toStrictEqual([stay.id]);
    expect(archivedItems(emptied.doc)).toHaveLength(0);
  });

  it("filters, counts, and groups archived items by calendar day and section", () => {
    const now = new Date(2026, 9, 25, 14, 0, 0);

    const makeItem = (
      n: number,
      text: string,
      sectionId: typeof INBOX,
      archivedAt: string,
      archivedFrom: string
    ): ShelfItem => ({
      ...NO_META,
      archivedAt,
      archivedFrom,
      captured: null,
      color: null,
      context: null,
      createdAt: "2026-10-01T10:00:00.000Z",
      done: true,
      html: null,
      id: ItemIdSchema.parse(uuid(n)),
      kind: "text",
      links: [],
      sectionId,
      text,
      via: "typed",
    });

    const WORK = SectionIdSchema.parse(uuid(2));

    const doc: ShelfDoc = {
      activeSectionId: INBOX,
      items: [
        makeItem(
          11,
          "Today note",
          INBOX,
          new Date(2026, 9, 25, 9, 0, 0).toISOString(),
          "Inbox"
        ),
        makeItem(
          12,
          "Yesterday design doc",
          WORK,
          new Date(2026, 9, 24, 18, 0, 0).toISOString(),
          "Work"
        ),
        makeItem(
          13,
          "Earlier sprint note",
          WORK,
          new Date(2026, 9, 10, 12, 0, 0).toISOString(),
          "Work"
        ),
        makeItem(
          14,
          "Three days ago note",
          INBOX,
          new Date(2026, 9, 22, 12, 0, 0).toISOString(),
          "Inbox"
        ),
        makeItem(
          15,
          "Another yesterday note",
          INBOX,
          new Date(2026, 9, 24, 8, 0, 0).toISOString(),
          "Inbox"
        ),
        makeItem(
          16,
          "Another date earlier this week",
          INBOX,
          new Date(2026, 9, 23, 8, 0, 0).toISOString(),
          "Inbox"
        ),
      ],
      schemaVersion: 4,
      sections: [
        { id: INBOX, name: "Inbox" },
        { id: WORK, name: "Work" },
      ],
    };

    expect([
      countArchivedMatches(doc, "note", now),
      countArchivedMatches(doc, "", now),
    ]).toStrictEqual([4, 0]);

    // The section an item came from is searched as part of it.
    const fromWork = filterArchivedItems(doc, "work", now);

    expect(fromWork.map((item) => item.id)).toStrictEqual([
      ItemIdSchema.parse(uuid(12)),
      ItemIdSchema.parse(uuid(13)),
    ]);

    const grouped = groupArchivedByDate(filterArchivedItems(doc, "", now), now);

    expect(grouped.map((group) => group.day)).toStrictEqual([
      "2026-10-25",
      "2026-10-24",
      "2026-10-23",
      "2026-10-22",
      "2026-10-10",
    ]);
    expect(
      grouped
        .slice(0, 2)
        .map((group) => [group.label, group.items.map((item) => item.id)])
    ).toStrictEqual([
      ["Today", [ItemIdSchema.parse(uuid(11))]],
      [
        "Yesterday",
        [ItemIdSchema.parse(uuid(12)), ItemIdSchema.parse(uuid(15))],
      ],
    ]);
  });
});
