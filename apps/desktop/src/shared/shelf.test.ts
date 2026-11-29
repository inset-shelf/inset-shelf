import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { CodePlaceSchema, isCapturedText } from "./code-place";
import { textEntry } from "./fixtures/entries";
import v3 from "./fixtures/shelf-v3.json";
import v4 from "./fixtures/shelf-v4.json";
import {
  applyOp,
  copiedNote,
  storedFilesOf,
  groupItems,
  itemsAsList,
  htmlWithPicture,
  itemText,
  itemTextWithLink,
  emptyShelf,
  ATTACHMENTS_MAX,
  AttachedImageSchema,
  AttachmentIdSchema,
  AttachmentSchema,
  ContextSchema,
  FileItemSchema,
  ItemIdSchema,
  parseComposer,
  SectionIdSchema,
  TEXT_MAX,
  ShelfDocSchema,
  ShelfOpSchema,
  UNDO_MAX,
  fitText,
  withPinLabel,
  withStepBack,
} from "./shelf";
import type {
  OpEnv,
  ShelfDoc,
  ShelfItem,
  ShelfOp,
  MainOp,
  Removed,
} from "./shelf";
import { parseShelfDocument } from "./shelf-formats";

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

    expect(cleared.doc.items.map((item) => item.id)).toStrictEqual([a.id]);
    expect(cleared.discarded).toBe(1);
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

  it("keeps a page opened from a file as the selection's source", () => {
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

    expect(
      parseShelfDocument(JSON.stringify(doc))?.items[0]?.context?.url
    ).toBe(url);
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

  it("clears the checked items of the section asked for", () => {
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

    expect(discarded).toBe(1);
    expect(doc.items).toHaveLength(2);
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

describe(htmlWithPicture, () => {
  it("puts the picture after the HTML, inside it", () => {
    expect(
      htmlWithPicture("<ol><li>Fix the &lt;nav&gt;</li></ol>", {
        alt: 'The "nav" bar',
        base64: "iVBORw0KGgo=",
        width: 480.4,
      })
    ).toBe(
      '<ol><li>Fix the &lt;nav&gt;</li></ol><p><img src="data:image/png;base64,iVBORw0KGgo=" width="480" alt="The &quot;nav&quot; bar"></p>'
    );
  });
});

describe("setColor", () => {
  it("tags an item with a colour and clears it again", () => {
    const e = env();

    const { doc } = apply(
      emptyShelf(INBOX),
      [{ text: "x", type: "compose" }],
      e
    );

    const [item] = doc.items;

    if (item === undefined) {
      throw new Error("missing item");
    }

    const tagged = apply(
      doc,
      [{ color: "green", id: item.id, type: "setColor" }],
      e
    ).doc;

    expect(tagged.items[0]?.color).toBe("green");
    expect(
      apply(tagged, [{ color: null, id: item.id, type: "setColor" }], e).doc
        .items[0]?.color
    ).toBeNull();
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
});

/** The one entry these ops make, and its id, which its own picture or file answers to. */
const made = (ops: readonly (ShelfOp | MainOp)[]) => {
  const { doc } = apply(emptyShelf(INBOX), ops);
  const [item] = doc.items;

  if (item === undefined) {
    throw new Error("missing item");
  }

  return { doc, id: item.id, own: AttachmentIdSchema.parse(item.id) };
};

const removeFrom = (doc: ShelfDoc, id: string, attachmentId: string) =>
  applyOp(
    doc,
    {
      attachmentId: AttachmentIdSchema.parse(attachmentId),
      id: ItemIdSchema.parse(id),
      type: "removeAttachment",
    },
    env(),
    []
  ).doc;

describe("an image's or file's own picture or file, by its attachment id", () => {
  const picture = (n: number) => ({
    file: `${uuid(n)}.png`,
    heightPx: 600,
    pixelsPerDip: 2,
    widthPx: 960,
  });

  const shot: MainOp = {
    context: null,
    image: picture(50),
    pins: [],
    source: null,
    type: "addImage",
    via: "screenshot",
  };

  const plan: MainOp = {
    context: null,
    file: { bytes: 19, name: "plan.pdf", stored: `${uuid(60)}.pdf` },
    type: "addFile",
  };

  it("takes an image's or file's words in place of its title and caption, and an emptied edit clears them", () => {
    const image = made([shot]);

    const titled = apply(image.doc, [
      { id: image.id, title: "Login", type: "setTitle" },
      { id: image.id, note: "Spacing", type: "editNote" },
      { id: image.id, text: "Login\nSpacing fixed", type: "editText" },
    ]).doc;

    const emptied = apply(titled, [
      { id: image.id, text: "  ", type: "editText" },
    ]).doc;

    const file = made([plan]);

    const noted = apply(file.doc, [
      { id: file.id, text: "Numbers for Friday", type: "editText" },
    ]).doc;

    expect({
      emptied: emptied.items[0],
      noted: noted.items[0],
      titled: titled.items[0],
      valid: [titled, emptied, noted].map(
        (doc) => ShelfDocSchema.safeParse(doc).success
      ),
    }).toMatchObject({
      emptied: { note: "", title: null },
      noted: { note: "Numbers for Friday", title: null },
      titled: { note: "Login\nSpacing fixed", title: null },
      valid: [true, true, true],
    });
  });

  it("asks for words in an edit, never for some, and keeps a note's words when an edit holds only spaces", () => {
    const note = made([{ text: "Chairs", type: "compose" }]);

    expect({
      kept: apply(note.doc, [{ id: note.id, text: "   ", type: "editText" }])
        .doc.items[0],
      schema: ShelfOpSchema.safeParse({
        id: note.id,
        text: "",
        type: "editText",
      }).success,
    }).toMatchObject({ kept: { text: "Chairs" }, schema: true });
  });

  it("pins and annotates an image's own picture by its id, and leaves a file's own file alone", () => {
    const image = made([shot]);

    const pinned = apply(image.doc, [
      {
        attachmentId: image.own,
        id: image.id,
        pins: [{ label: " Too close ", x: 10, y: 20 }],
        type: "setAttachmentPins",
      },
    ]).doc;

    const annotated = applyOp(
      pinned,
      {
        attachmentId: image.own,
        id: image.id,
        image: picture(51),
        type: "replaceAttachmentImage",
      },
      env(),
      []
    );

    const file = made([plan]);

    expect({
      annotated: annotated.doc.items[0],
      discarded: annotated.discarded.flatMap(storedFilesOf),
      file: applyOp(
        file.doc,
        {
          attachmentId: file.own,
          id: file.id,
          pins: [{ x: 1, y: 1 }],
          type: "setAttachmentPins",
        },
        env(),
        []
      ).doc.items[0],
    }).toStrictEqual({
      annotated: {
        ...image.doc.items[0],
        image: picture(51),
        pins: [{ label: "Too close", x: 10, y: 20 }],
      },
      discarded: [`${uuid(50)}.png`],
      file: file.doc.items[0],
    });
  });

  it("never removes an entry's own picture or file, nor the last attachment of an entry with no words, and removes a captionless image's one attached file", () => {
    const image = made([shot]);
    const attached = fileAt(70);

    const holding = apply(image.doc, [
      { attachments: [attached], id: image.id, type: "attach" },
    ]).doc;

    const spaces = {
      ...holding,
      items: [
        textEntry({
          attachments: [attached],
          id: uuid(80),
          sectionId: INBOX,
          text: "   ",
        }),
      ],
    };

    expect({
      lastOfSpaces: removeFrom(spaces, uuid(80), attached.id) === spaces,
      own: removeFrom(holding, image.id, image.own) === holding,
      theFile: removeFrom(holding, image.id, attached.id).items[0]?.attachments,
    }).toStrictEqual({ lastOfSpaces: true, own: true, theFile: [] });
  });
});

/** A shelf with one note of these words holding one file. */
const holdingFile = (text: string): ShelfDoc => ({
  ...emptyShelf(INBOX),
  items: [
    textEntry({
      attachments: [fileAt(70)],
      id: uuid(80),
      sectionId: INBOX,
      text,
    }),
  ],
});

const editNote80 = (doc: ShelfDoc, text: string) =>
  applyOp(
    doc,
    { id: ItemIdSchema.parse(uuid(80)), text, type: "editText" },
    env(),
    []
  ).doc;

/** Whether an edit and a new note of these words are asked for as the page asks. */
const askedFor = (text: string) =>
  [
    { id: uuid(80), text, type: "editText" },
    { text, type: "compose" },
  ].map((op) => ShelfOpSchema.safeParse(op).success);

describe("an entry's words beside its attachments", () => {
  it("clears a note's words when it holds an attachment, and keeps them when it holds none", () => {
    const cleared = editNote80(holdingFile("Chairs"), "   ");

    const bare = {
      ...emptyShelf(INBOX),
      items: [textEntry({ id: uuid(80), sectionId: INBOX, text: "Chairs" })],
    };

    expect({
      bare: editNote80(bare, "   ").items[0],
      cleared: cleared.items[0],
      saved: ShelfDocSchema.safeParse(cleared).success,
    }).toMatchObject({
      bare: { text: "Chairs" },
      cleared: { attachments: [fileAt(70)], text: "" },
      saved: true,
    });
  });

  it("takes words as long as an older shelf's title, a newline and its caption", () => {
    const longest = "w".repeat(20_301);
    const edited = editNote80(holdingFile("Chairs"), longest);

    expect({
      edited: edited.items[0],
      over: askedFor(`${longest}w`),
      saved: ShelfDocSchema.safeParse(edited).success,
      within: askedFor(longest),
    }).toMatchObject({
      edited: { text: longest },
      over: [false, false],
      saved: true,
      within: [true, true],
    });
  });

  it("adds nothing for a selection whose kept words are only spaces", () => {
    const doc = emptyShelf(INBOX);

    expect(
      applyOp(
        doc,
        {
          context: null,
          html: null,
          text: `${" ".repeat(TEXT_MAX)}word`,
          type: "addText",
          via: "selection",
        },
        env(),
        []
      ).doc
    ).toBe(doc);
  });
});

describe("an entry an older shelf filled past 12", () => {
  const v4Text = JSON.stringify(v4);
  const FULL = ItemIdSchema.parse("5e0a7c3d-2b1f-4c8e-9d6a-1f2e3d4c5215");
  const LAST = AttachmentIdSchema.parse("5e0a7c3d-2b1f-4c8e-9d6a-1f2e3d4c5629");
  const opened = parseShelfDocument(v4Text) ?? never();

  const full = (doc: ShelfDoc) =>
    doc.items.find((item) => item.id === FULL) ?? never();

  it("takes no more attachments", () => {
    expect(
      applyOp(
        opened,
        { attachments: [fileAt(90), fileAt(92)], id: FULL, type: "attach" },
        env(),
        []
      ).doc
    ).toBe(opened);
  });

  it("takes back an attachment removed from it, in its place", () => {
    const index = full(opened).attachments.findIndex(
      (attachment) => attachment.id === LAST
    );

    const attachment = full(opened).attachments[index] ?? never();

    const removed = applyOp(
      opened,
      { attachmentId: LAST, id: FULL, type: "removeAttachment" },
      env(),
      []
    ).doc;

    const back = applyOp(
      removed,
      { attachment, id: FULL, index, type: "insertAttachment" },
      env(),
      []
    ).doc;

    expect({
      back: full(back),
      removed: full(removed).attachments.length,
    }).toStrictEqual({
      back: full(opened),
      removed: full(opened).attachments.length - 1,
    });
  });
});
