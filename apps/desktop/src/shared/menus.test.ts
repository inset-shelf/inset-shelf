import { describe, expect, it } from "vite-plus/test";

import { CODE_EDITORS } from "./code-editors";
import { fileEntry, pictureEntry, textEntry } from "./fixtures/entries";
import { resolveShortcuts } from "./keybindings";
import type { ShortcutMap } from "./keybindings";
import {
  isAppChord,
  isBarePress,
  itemMenu,
  menuChoiceForKey,
  pickedMenu,
  pressesAccelerator,
  sectionMenu,
  shelfMenu,
  shelfMenuKeys,
} from "./menus";
import type { MenuEntry, MenuKeyPress } from "./menus";
import { AttachmentIdSchema, emptyShelf, SectionIdSchema } from "./shelf";
import type { ShelfDoc, ShelfItem } from "./shelf";

const uuid = (n: number) =>
  `3f1c2b9e-4a7d-4e21-9b0c-5d8e6f7a1b${String(n).padStart(2, "0")}`;

const INBOX = SectionIdSchema.parse(uuid(1));
const LATER = SectionIdSchema.parse(uuid(2));

const labels = (entries: readonly MenuEntry[]): string[] =>
  entries.map((entry) => (entry.kind === "separator" ? "---" : entry.label));

const press = (
  key: string,
  modifiers: Partial<MenuKeyPress> = {}
): MenuKeyPress => ({
  altKey: false,
  code: key.length === 1 ? `Key${key.toUpperCase()}` : key,
  ctrlKey: false,
  metaKey: false,
  repeat: false,
  shiftKey: false,
  ...modifiers,
  key,
});

/** What Copy offers in an item's menu: its list's labels, or Copy alone where it has no list. */
const copyLabels = (entries: readonly MenuEntry[]): string[] => {
  const copy = entries.find(
    (entry): entry is Exclude<MenuEntry, { readonly kind: "separator" }> =>
      entry.kind !== "separator" && entry.label === "Copy"
  );

  if (copy === undefined) {
    throw new Error("no Copy entry");
  }

  return copy.kind === "group" ? labels(copy.entries) : [copy.label];
};

const doc: ShelfDoc = {
  ...emptyShelf(INBOX),
  items: [
    textEntry({
      createdAt: "2026-10-22T10:00:00.000Z",
      done: true,
      id: uuid(10),
      sectionId: INBOX,
      text: "done here",
    }),
  ],
  sections: [
    { id: INBOX, name: "Inbox" },
    { id: LATER, name: "Later" },
  ],
};

const image = pictureEntry({
  color: "blue",
  createdAt: "2026-10-22T10:00:00.000Z",
  id: uuid(11),
  image: {
    file: `${uuid(50)}.png`,
    heightPx: 300,
    pixelsPerDip: 1,
    widthPx: 480,
  },
  sectionId: INBOX,
  via: "area",
});

/** The entry ⌘O runs in an item's menu. */
const openOf = (item: ShelfItem) =>
  itemMenu(item, { ...doc, items: [item] }).find(
    (entry) =>
      entry.kind === "choice" && entry.accelerator === "CommandOrControl+O"
  );

describe(shelfMenu, () => {
  it("starts a section, holds Float on Top and opens Archive, Settings and Help, without listing the sections", () => {
    expect(labels(shelfMenu())).toStrictEqual([
      "Command Palette",
      "New Section",
      "---",
      "Archive",
      "---",
      "Float on Top",
      "---",
      "Settings",
      "Help",
    ]);
  });

  it("holds New Window Link, Float on Top and the tutorial too where there is no menu bar", () => {
    const entries = shelfMenu({ floatOnTop: true, menuBar: false });

    expect(labels(entries)).toStrictEqual([
      "Command Palette",
      "New Section",
      "New Window Link…",
      "---",
      "Archive",
      "---",
      "Float on Top",
      "---",
      "Settings",
      "Getting Started",
      "Show Me Around",
      "What’s New",
      "Changelog",
      "Help",
      "Send Feedback…",
    ]);
    expect(entries[2]).toMatchObject({
      accelerator: "Shift+CommandOrControl+L",
      choice: { kind: "newWindowLink" },
    });
    expect(entries[6]).toMatchObject({
      checked: true,
      choice: { kind: "setFloatOnTop", on: false },
    });
  });

  it.each([
    ["macOS", undefined, []],
    ["Windows", { floatOnTop: true, menuBar: false }, ["New Window Link…"]],
  ] as const)(
    "offers Snap Back Beside Window on %s only once the shelf is dragged",
    (_system, windowMenu, extra) => {
      const held = shelfMenu(windowMenu, undefined, true);

      expect(labels(shelfMenu(windowMenu))).not.toContain(
        "Snap Back Beside Window"
      );
      expect(labels(held).slice(0, 7 + extra.length)).toStrictEqual([
        "Command Palette",
        "New Section",
        ...extra,
        "---",
        "Archive",
        "---",
        "Snap Back Beside Window",
        "---",
      ]);
      expect(held[5 + extra.length]).toMatchObject({
        choice: { kind: "snapBack" },
        enabled: true,
      });
    }
  );

  it("opens the command palette with the user's keys, from the open menu too", () => {
    for (const mac of [true, false]) {
      const keys = {
        ...resolveShortcuts({}, mac),
        commandPalette: "Shift+CommandOrControl+K",
      };

      const entries = shelfMenu(undefined, keys);
      const command = mac ? { metaKey: true } : { ctrlKey: true };

      expect(entries[0]).toMatchObject({
        accelerator: "Shift+CommandOrControl+K",
        choice: { kind: "commandPalette" },
      });
      expect(
        menuChoiceForKey(
          entries,
          press("k", { ...command, shiftKey: true }),
          mac
        )
      ).toStrictEqual({ kind: "commandPalette" });
      expect(menuChoiceForKey(entries, press("k", command), mac)).toBeNull();
    }

    expect(
      shelfMenu(undefined, {
        ...resolveShortcuts({}, true),
        commandPalette: null,
      })[0]
    ).not.toHaveProperty("accelerator");
  });

  it("opens the docs from Help on every system", () => {
    for (const entries of [
      shelfMenu(),
      shelfMenu({ floatOnTop: false, menuBar: false }),
    ]) {
      expect(entries).toContainEqual(
        expect.objectContaining({ choice: { kind: "openHelp" } })
      );
    }
  });

  it("offers Send Feedback last, only without a menu bar", () => {
    expect(
      shelfMenu({ floatOnTop: false, menuBar: false }).at(-1)
    ).toMatchObject({
      choice: { kind: "sendFeedback" },
      label: "Send Feedback…",
    });
    expect(shelfMenu().at(-1)).toMatchObject({ choice: { kind: "openHelp" } });
  });
});

describe("Link Window in an item's menu", () => {
  const item = image;

  it("is offered on Windows, which has no Item menu", () => {
    expect(
      itemMenu(item, doc, false).find(
        (entry) => entry.kind === "choice" && entry.label === "Link Window…"
      )
    ).toMatchObject({ choice: { id: item.id, kind: "linkWindow" } });
  });

  it("stays in the Item menu on macOS", () => {
    expect(labels(itemMenu(item, doc, true))).not.toContain("Link Window…");
  });
});

describe(sectionMenu, () => {
  const [inbox, later] = doc.sections;

  if (inbox === undefined || later === undefined) {
    throw new Error("missing fixture");
  }

  it("offers new items here, renaming, archiving checked and deleting", () => {
    expect(labels(sectionMenu(later, doc))).toStrictEqual([
      "Add Items Here",
      "Rename",
      "Archive Checked",
      "---",
      "Delete Section",
    ]);
  });

  it("leaves out new items here for the section that already takes them", () => {
    expect(labels(sectionMenu(inbox, doc))[0]).toBe("Rename");
  });

  it("marks deleting in red", () => {
    expect(sectionMenu(later, doc).at(-1)).toMatchObject({
      destructive: true,
    });
  });

  it("archives checked items only in a section that has active checked items", () => {
    const archiveChecked = (section: typeof inbox) =>
      sectionMenu(section, doc).find(
        (entry) => entry.kind === "choice" && entry.label === "Archive Checked"
      );

    expect(archiveChecked(inbox)).toMatchObject({ enabled: true });
    expect(archiveChecked(later)).toMatchObject({ enabled: false });
  });

  it("keeps the last section", () => {
    expect(
      sectionMenu(inbox, { ...doc, sections: [inbox] }).at(-1)
    ).toMatchObject({ enabled: false, label: "Delete Section" });
  });
});

/** What the menu of a ChatGPT item offers to open on Windows, by what the item kept and whether chats are looked up. */
const chatGptOpenEntry = (
  chatLookups: boolean,
  context: {
    readonly title: string | null;
    readonly url?: string;
    readonly appLink?: string;
  }
) => {
  const [item] = doc.items;

  if (item === undefined) {
    throw new Error("missing item");
  }

  return itemMenu(
    {
      ...item,
      context: {
        app: "ChatGPT",
        appLink: context.appLink ?? null,
        code: null,
        title: context.title,
        url: context.url ?? null,
      },
    },
    doc,
    false,
    "row",
    resolveShortcuts({}, false),
    CODE_EDITORS,
    chatLookups
  ).find((each) => each.kind === "choice" && each.choice.kind === "openSource");
};

describe(itemMenu, () => {
  it("names the actions for the item's kind and state", () => {
    const [item] = doc.items;

    if (item === undefined) {
      throw new Error("missing item");
    }

    expect(labels(itemMenu(item, doc))).toStrictEqual([
      "Copy",
      "---",
      "Details",
      "Edit",
      "Uncheck",
      "Move to",
      "---",
      "Colour",
      "---",
      "Archive",
      "Delete",
    ]);
    expect(itemMenu(item, doc)[5]).toMatchObject({
      entries: [
        { choice: { kind: "moveTo", sectionId: LATER }, label: "Later" },
      ],
      kind: "group",
    });
  });

  it("lets an image be opened, copies it with its picture listed, and shows its colour in the swatch row", () => {
    const entries = itemMenu(image, { ...doc, items: [image] });

    expect(labels(entries).slice(0, 5)).toStrictEqual([
      "Copy",
      "---",
      "Details",
      "Annotate",
      "Edit",
    ]);
    expect(copyLabels(entries)).toStrictEqual(["Copy", "Copy with Details"]);
    expect(entries.find((entry) => entry.kind === "colors")).toStrictEqual({
      current: "blue",
      id: image.id,
      kind: "colors",
      label: "Colour",
    });
  });

  describe("⌘O", () => {
    const shot = {
      addedAt: "2026-10-22T10:00:00.000Z",
      id: AttachmentIdSchema.parse(uuid(62)),
      image: {
        file: `${uuid(63)}.png`,
        heightPx: 300,
        pixelsPerDip: 1,
        widthPx: 480,
      },
      kind: "image" as const,
      name: "Screenshot",
      pins: [],
    };

    const note = textEntry({
      attachments: [shot],
      createdAt: "2026-10-22T10:00:00.000Z",
      id: uuid(12),
      sectionId: INBOX,
      text: "see the banner",
    });

    it("annotates the picture a typed note holds when the note came from nowhere", () => {
      expect(openOf(note)).toMatchObject({
        choice: { id: note.id, kind: "open" },
        label: "Annotate",
      });
    });

    it("opens where a note came from before annotating its picture", () => {
      const fromPage = {
        ...note,
        context: {
          app: "Safari",
          appLink: null,
          code: null,
          title: "Status",
          url: "https://status.example.com/",
        },
      };

      expect(openOf(fromPage)).toMatchObject({
        choice: { id: note.id, kind: "openSource" },
        label: "Open Page",
      });
    });

    it("annotates a picture that came with a page it was taken on", () => {
      const fromPage = {
        ...image,
        context: {
          app: "Safari",
          appLink: null,
          code: null,
          title: "Status",
          url: "https://status.example.com/",
        },
      };

      expect(openOf(fromPage)).toMatchObject({
        choice: { id: image.id, kind: "open" },
        label: "Annotate",
      });
    });

    it("annotates a picture attached to a file", () => {
      const file = fileEntry({ attachments: [shot], id: uuid(13) });

      expect(openOf(file)).toMatchObject({
        choice: { id: file.id, kind: "open" },
        label: "Annotate",
      });
    });

    it("does nothing for a note with no picture and no source", () => {
      const [item] = doc.items;

      if (item === undefined) {
        throw new Error("missing item");
      }

      expect(openOf(item)).toBeUndefined();
    });
  });

  it("says Edit for every kind of entry, never Edit Caption", () => {
    for (const item of [image, fileEntry({ id: uuid(14) }), ...doc.items]) {
      const shown = labels(itemMenu(item, { ...doc, items: [item] }));

      expect(shown).toContain("Edit");
      expect(shown).not.toContain("Edit Caption");
    }
  });

  it("offers Copy Source only for an item that knows where it came from", () => {
    const sourced = {
      ...image,
      context: {
        app: "IntelliJ IDEA",
        appLink: null,
        code: null,
        title: "PaymentReconciliationService.java – backend",
        url: null,
      },
    };

    expect(copyLabels(itemMenu(sourced, doc))).toStrictEqual([
      "Copy",
      "Copy with Details",
      "Copy Source",
    ]);
    expect(copyLabels(itemMenu(image, doc))).not.toContain("Copy Source");
  });

  describe("Copy", () => {
    const linked: ShelfItem = {
      ...textEntry({ id: uuid(13), sectionId: INBOX, text: "Pricing" }),
      context: {
        app: "Safari",
        appLink: null,
        code: null,
        title: "Pricing – Acme",
        url: "https://example.com/pricing",
      },
    };

    const linkedDoc = { ...doc, items: [linked] };

    it("is one entry whose list starts with plain Copy and ⌘C, then each format the item has, in both places", () => {
      for (const place of ["row", "details"] as const) {
        const entries = itemMenu(linked, linkedDoc, true, place);

        const copies = entries.filter(
          (entry) =>
            entry.kind !== "separator" && entry.label.startsWith("Copy")
        );

        expect(copies).toHaveLength(1);
        expect(entries[0]).toStrictEqual({
          entries: [
            {
              accelerator: "CommandOrControl+C",
              choice: { id: linked.id, kind: "copy" },
              enabled: true,
              kind: "choice",
              label: "Copy",
            },
            {
              accelerator: "Alt+CommandOrControl+C",
              choice: { id: linked.id, kind: "copyDetails" },
              enabled: true,
              kind: "choice",
              label: "Copy with Details",
            },
            {
              choice: { id: linked.id, kind: "copyWithLink" },
              enabled: true,
              kind: "choice",
              label: "Copy with Link",
            },
            {
              choice: { id: linked.id, kind: "copySource" },
              enabled: true,
              kind: "choice",
              label: "Copy Source",
            },
          ],
          kind: "group",
          label: "Copy",
        });
      }
    });

    it("stays plain Copy, with no list, for an item with no other format", () => {
      const plain = textEntry({ id: uuid(14), sectionId: INBOX });

      expect(itemMenu(plain, { ...doc, items: [plain] })[0]).toStrictEqual({
        accelerator: "CommandOrControl+C",
        choice: { id: plain.id, kind: "copy" },
        enabled: true,
        kind: "choice",
        label: "Copy",
      });
    });

    const details = (keys: ShortcutMap) => {
      const [copy] = itemMenu(linked, linkedDoc, true, "row", keys);

      return copy?.kind === "group"
        ? copy.entries.find(
            (entry) =>
              entry.kind === "choice" && entry.label === "Copy with Details"
          )
        : undefined;
    };

    it("shows the user's own key for Copy with Details, and none once they removed it", () => {
      const own = {
        ...resolveShortcuts({}, true),
        copyDetails: "Shift+CommandOrControl+D",
      };

      const none = { ...resolveShortcuts({}, true), copyDetails: null };

      expect(details(own)).toMatchObject({
        accelerator: "Shift+CommandOrControl+D",
      });
      expect(details(none)).not.toHaveProperty("accelerator");
    });

    it("answers ⌘C, Ctrl+C and ⌥⌘C from the top of the menu, with Copy's list closed", () => {
      const entries = itemMenu(linked, linkedDoc);

      expect(
        menuChoiceForKey(entries, press("c", { metaKey: true }), true)
      ).toStrictEqual({ id: linked.id, kind: "copy" });
      expect(
        menuChoiceForKey(entries, press("c", { ctrlKey: true }), false)
      ).toStrictEqual({ id: linked.id, kind: "copy" });
      expect(
        menuChoiceForKey(
          entries,
          press("c", { altKey: true, metaKey: true }),
          true
        )
      ).toStrictEqual({ id: linked.id, kind: "copyDetails" });
    });
  });

  it("offers Details on the row, not in the details the item is open in", () => {
    const [item] = doc.items;

    if (item === undefined) {
      throw new Error("missing item");
    }

    expect(labels(itemMenu(item, doc, true, "row")).slice(0, 4)).toStrictEqual([
      "Copy",
      "---",
      "Details",
      "Edit",
    ]);
    expect(
      labels(itemMenu(item, doc, true, "details")).slice(0, 4)
    ).toStrictEqual(["Copy", "---", "Edit", "Uncheck"]);
  });

  it("offers Copy with Details only for an item that has some", () => {
    const [item] = doc.items;

    if (item === undefined) {
      throw new Error("missing item");
    }

    const withSteps = {
      ...item,
      steps: [{ done: false, id: uuid(70), text: "Reply" }],
    };

    const withAttachment = {
      ...item,
      attachments: [
        {
          addedAt: "2026-10-22T10:00:00.000Z",
          file: { bytes: 3, name: "Quote.pdf", stored: `${uuid(61)}.pdf` },
          id: AttachmentIdSchema.parse(uuid(60)),
          kind: "file" as const,
        },
      ],
    };

    expect(copyLabels(itemMenu(item, doc))).toStrictEqual(["Copy"]);
    expect(copyLabels(itemMenu(withSteps, doc))).toStrictEqual([
      "Copy",
      "Copy with Details",
    ]);
    expect(copyLabels(itemMenu(withAttachment, doc))).toStrictEqual([
      "Copy",
      "Copy with Details",
    ]);
  });

  it("offers Copy with Details for a code capture with nothing more, which it copies under its file, and not for prose from the same editor", () => {
    const [item] = doc.items;

    if (item === undefined) {
      throw new Error("missing item");
    }

    const from = (file: string) => ({
      ...item,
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
      via: "selection" as const,
    });

    expect(
      (["row", "details"] as const).map((place) =>
        copyLabels(itemMenu(from("recall.ts"), doc, true, place))
      )
    ).toStrictEqual([
      ["Copy", "Copy with Details", "Copy Source"],
      ["Copy", "Copy with Details", "Copy Source"],
    ]);
    expect(copyLabels(itemMenu(from("README.md"), doc))).toStrictEqual([
      "Copy",
      "Copy Source",
    ]);
  });

  it("opens a text item where it came from: its desktop app, else its page", () => {
    const [item] = doc.items;

    if (item === undefined) {
      throw new Error("missing item");
    }

    const from = (app: string, url: string | null) =>
      itemMenu(
        {
          ...item,
          context: { app, appLink: null, code: null, title: "Chat", url },
        },
        doc
      ).find(
        (entry) => entry.kind === "choice" && entry.choice.kind === "openSource"
      );

    expect(from("ChatGPT", null)).toMatchObject({
      accelerator: "CommandOrControl+O",
      label: "Open in ChatGPT",
    });
    expect(from("Zen", "https://example.com/")).toMatchObject({
      label: "Open Page",
    });
    expect(from("Zen", null)).toBeUndefined();
  });

  describe("a ChatGPT item kept without a link, elsewhere than macOS", () => {
    const THREAD = "codex://threads/3f1c2b9e-4a7d-4e21-9b0c-5d8e6f7a1b07";

    it("offers ChatGPT, found by the item's title, while chat lookups are on", () => {
      expect(chatGptOpenEntry(true, { title: "Chat" })).toMatchObject({
        accelerator: "CommandOrControl+O",
        label: "Open in ChatGPT",
      });
      expect(chatGptOpenEntry(true, { title: null })).toBeUndefined();
    });

    it("offers nothing to open while chat lookups are off, when its title finds no thread", () => {
      expect(chatGptOpenEntry(false, { title: "Chat" })).toBeUndefined();
    });

    it("offers its saved page while chat lookups are off", () => {
      expect(
        chatGptOpenEntry(false, {
          title: "Chat",
          url: "https://chatgpt.com/c/chat",
        })
      ).toMatchObject({
        accelerator: "CommandOrControl+O",
        label: "Open Page",
      });
    });

    it("offers ChatGPT at its own link while chat lookups are off", () => {
      expect(
        chatGptOpenEntry(false, { appLink: THREAD, title: "Chat" })
      ).toMatchObject({
        accelerator: "CommandOrControl+O",
        label: "Open in ChatGPT",
      });
    });
  });

  it("offers a desktop app elsewhere than macOS only with a link to open at", () => {
    const [item] = doc.items;

    if (item === undefined) {
      throw new Error("missing item");
    }

    const label = (
      app: string,
      url: string | null,
      appLink: string | null = null
    ) =>
      itemMenu(
        { ...item, context: { app, appLink, code: null, title: "Chat", url } },
        doc,
        false
      ).find(
        (entry) => entry.kind === "choice" && entry.choice.kind === "openSource"
      );

    expect(label("Slack", null)).toBeUndefined();
    expect(label("Slack", "https://acme.slack.com/archives/C1")).toMatchObject({
      label: "Open Page",
    });
    expect(
      label(
        "Claude",
        "https://claude.ai/chat/3f1c2b9e-4a7d-4e21-9b0c-5d8e6f7a1b01"
      )
    ).toMatchObject({ label: "Open in Claude" });
    expect(
      label(
        "T3 Code",
        null,
        "t3code://threads/local/3f1c2b9e-4a7d-4e21-9b0c-5d8e6f7a1b01"
      )
    ).toMatchObject({ label: "Open in T3 Code" });
  });

  it("offers to open a code item's file in its editor, and nothing new for an item from the same editor without one", () => {
    const [item] = doc.items;

    if (item === undefined) {
      throw new Error("missing item");
    }

    const code = {
      file: "/Users/anna/p/recall.ts",
      line: null,
      root: "/Users/anna/p",
    };

    const from = (place: typeof code | null) =>
      itemMenu(
        {
          ...item,
          context: {
            app: "Code",
            appLink: null,
            code: place,
            title: "recall.ts — p",
            url: null,
          },
        },
        doc
      );

    expect(
      from(code).find(
        (entry) => entry.kind === "choice" && entry.choice.kind === "openSource"
      )
    ).toMatchObject({
      accelerator: "CommandOrControl+O",
      label: "Open in Code",
    });
    expect(
      labels(from(code)).filter((label) => label !== "Open in Code")
    ).toStrictEqual(labels(from(null)));
    expect(labels(from(null))).not.toContain("Open in Code");
  });

  it("says a code file is shown in its folder when no address opens it, and offers nothing for an app it does not know", () => {
    const [item] = doc.items;

    if (item === undefined) {
      throw new Error("missing item");
    }

    const open = (app: string, file: string) =>
      itemMenu(
        {
          ...item,
          context: {
            app,
            appLink: null,
            code: { file, line: null, root: null },
            title: "a.ts — p",
            url: null,
          },
        },
        doc
      ).find(
        (entry) => entry.kind === "choice" && entry.choice.kind === "openSource"
      );

    expect(open("Code", "/Users/anna/p/a:12.ts")).toMatchObject({
      label: "Show in Finder",
    });
    expect(open("Code", "/Users/anna/p/all.code-workspace")).toMatchObject({
      label: "Show in Finder",
    });
    expect(open("Zed", "/Users/anna/p/a.ts")).toBeUndefined();
  });
});

describe(pickedMenu, () => {
  it("acts on all picked items at once", () => {
    const entries = pickedMenu([...doc.items, image], {
      ...doc,
      items: [...doc.items, image],
    });

    expect(labels(entries)).toStrictEqual([
      "Copy as List",
      "---",
      "Check Off All",
      "Move to",
      "---",
      "Archive 2 Items",
      "Delete 2 Items",
    ]);
    expect(entries[0]).toMatchObject({
      choice: { ids: [doc.items[0]?.id, image.id], kind: "copyList" },
    });
  });
});

/** An entry by its label, inside a group such as Move to included. */
const choice = (entries: readonly MenuEntry[], label: string) =>
  entries
    .flatMap((entry) => (entry.kind === "group" ? entry.entries : [entry]))
    .find((entry) => entry.kind === "choice" && entry.label === label);

describe("keys shown beside an item's entries", () => {
  const NEXT = SectionIdSchema.parse(uuid(3));
  const item = textEntry({ id: uuid(13), sectionId: LATER, text: "middle" });

  const shelf: ShelfDoc = {
    ...doc,
    items: [item],
    sections: [...doc.sections, { id: NEXT, name: "Next week" }],
  };

  it("shows Space beside Check Off on the row, and Return beside Edit in details, without the menu answering either", () => {
    const row = itemMenu(item, shelf, true, "row");
    const details = itemMenu(item, shelf, true, "details");

    expect(choice(row, "Check Off")).toMatchObject({ hint: "Space" });
    expect(choice(row, "Edit")).not.toHaveProperty("hint");
    expect(choice(details, "Edit")).toMatchObject({ hint: "Enter" });
    expect(choice(details, "Check Off")).not.toHaveProperty("hint");
  });

  it("leaves Space and Return to the highlighted entry while the menu is open", () => {
    expect(
      menuChoiceForKey(itemMenu(item, shelf, true, "row"), press(" "), true)
    ).toBeNull();
    expect(
      menuChoiceForKey(
        itemMenu(item, shelf, true, "details"),
        press("Enter"),
        true
      )
    ).toBeNull();
  });

  it("shows Space beside Check Off All for picked items", () => {
    const items = [...doc.items, image];

    expect(
      choice(pickedMenu(items, { ...doc, items }), "Check Off All")
    ).toMatchObject({ hint: "Space" });
  });

  it("shows the user's keys for the sections just above and below, and moves there with them", () => {
    const keys: ShortcutMap = {
      ...resolveShortcuts({}, true),
      nextSection: "Alt+CommandOrControl+J",
      previousSection: null,
    };

    const entries = itemMenu(item, shelf, true, "row", keys);

    expect(choice(entries, "Inbox")).not.toHaveProperty("accelerator");
    expect(choice(entries, "Next week")).toMatchObject({
      accelerator: "Alt+CommandOrControl+J",
    });
    expect(
      menuChoiceForKey(
        entries,
        press("j", { altKey: true, metaKey: true }),
        true
      )
    ).toStrictEqual({ id: item.id, kind: "moveTo", sectionId: NEXT });

    expect(choice(itemMenu(item, shelf), "Inbox")).toMatchObject({
      accelerator: "Alt+CommandOrControl+Up",
    });
  });

  it("shows no section keys on a section further away", () => {
    const first = { ...item, sectionId: INBOX };
    const entries = itemMenu(first, { ...shelf, items: [first] });

    expect(choice(entries, "Later")).toMatchObject({
      accelerator: "Alt+CommandOrControl+Down",
    });
    expect(choice(entries, "Next week")).not.toHaveProperty("accelerator");
  });
});

describe(menuChoiceForKey, () => {
  const described: ShelfItem = { ...image, description: "Three problems" };
  const shelf = { ...doc, items: [...doc.items, described] };
  const menu = itemMenu(described, shelf);
  const { id } = described;

  it("runs the entry that shows the key, on the menu's own item", () => {
    expect(
      menuChoiceForKey(menu, press("c", { metaKey: true }), true)
    ).toStrictEqual({
      id,
      kind: "copy",
    });
    expect(menuChoiceForKey(menu, press("ArrowRight"), true)).toStrictEqual({
      id,
      kind: "details",
    });
    expect(
      menuChoiceForKey(menu, press("o", { metaKey: true }), true)
    ).toStrictEqual({
      id,
      kind: "open",
    });
  });

  it("reads ⌥⌘C by its physical key when ⌥ changes the character on a Mac", () => {
    expect(
      menuChoiceForKey(
        menu,
        { ...press("ç", { altKey: true, metaKey: true }), code: "KeyC" },
        true
      )
    ).toStrictEqual({ id, kind: "copyDetails" });
  });

  it("takes Delete as ⌫, as the list does", () => {
    expect(menuChoiceForKey(menu, press("Delete"), true)).toStrictEqual({
      id,
      kind: "remove",
    });
    expect(menuChoiceForKey(menu, press("Backspace"), true)).toStrictEqual({
      id,
      kind: "remove",
    });
  });

  it("uses Ctrl elsewhere than macOS, and not on a Mac", () => {
    expect(
      menuChoiceForKey(menu, press("c", { ctrlKey: true }), false)
    ).toStrictEqual({
      id,
      kind: "copy",
    });
    expect(
      menuChoiceForKey(menu, press("c", { ctrlKey: true }), true)
    ).toBeNull();
    expect(
      menuChoiceForKey(menu, press("c", { metaKey: true }), false)
    ).toBeNull();
  });

  it("leaves Return, Space and the arrows to the menu, and acts once on a held key", () => {
    expect(menuChoiceForKey(menu, press("Enter"), true)).toBeNull();
    expect(menuChoiceForKey(menu, press(" "), true)).toBeNull();
    expect(menuChoiceForKey(menu, press("ArrowDown"), true)).toBeNull();
    expect(menuChoiceForKey(menu, press("Escape"), true)).toBeNull();
    expect(
      menuChoiceForKey(menu, press("Backspace", { repeat: true }), true)
    ).toBeNull();
  });

  it("needs exactly the modifiers shown", () => {
    expect(
      menuChoiceForKey(
        menu,
        press("c", { metaKey: true, shiftKey: true }),
        true
      )
    ).toBeNull();
    expect(menuChoiceForKey(menu, press("c"), true)).toBeNull();
  });

  it("ignores a key its menu doesn't show", () => {
    const plain = textEntry({ id: uuid(12), sectionId: INBOX });

    expect(
      menuChoiceForKey(
        itemMenu(plain, { ...doc, items: [plain] }),
        press("c", { altKey: true, metaKey: true }),
        true
      )
    ).toBeNull();
  });

  it("deletes every picked item with ⌫, and leaves Space to the highlighted entry", () => {
    const items = [...doc.items, image];
    const picked = pickedMenu(items, { ...doc, items });
    const ids = [doc.items[0]?.id, image.id];

    expect(menuChoiceForKey(picked, press(" "), true)).toBeNull();
    expect(menuChoiceForKey(picked, press("Backspace"), false)).toStrictEqual({
      ids,
      kind: "removeMany",
    });
  });

  it("copies every picked item as a list with ⇧⌘C", () => {
    const items = [...doc.items, image];

    expect(
      menuChoiceForKey(
        pickedMenu(items, { ...doc, items }),
        press("c", { metaKey: true, shiftKey: true }),
        true
      )
    ).toStrictEqual({ ids: [doc.items[0]?.id, image.id], kind: "copyList" });
  });
});

describe("the keys the shelf's menu answers unseen", () => {
  it("answers the user's own keys for both, and neither once they removed it", () => {
    const keys = shelfMenuKeys({
      ...resolveShortcuts({}, true),
      newWindowLink: "Alt+CommandOrControl+L",
      shortcuts: null,
    });

    expect(
      menuChoiceForKey(
        shelfMenu(),
        press("l", { altKey: true, metaKey: true }),
        true,
        keys
      )
    ).toStrictEqual({ kind: "newWindowLink" });
    expect(
      menuChoiceForKey(
        shelfMenu(),
        press("l", { metaKey: true, shiftKey: true }),
        true,
        keys
      )
    ).toBeNull();
    expect(
      menuChoiceForKey(shelfMenu(), press("/", { metaKey: true }), true, keys)
    ).toBeNull();
  });

  it("starts a window link and shows Keyboard Shortcuts from the shelf's menu, which shows neither", () => {
    for (const [mac, modifier, entries] of [
      [true, { metaKey: true }, shelfMenu()],
      [
        false,
        { ctrlKey: true },
        shelfMenu({ floatOnTop: false, menuBar: false }),
      ],
    ] as const) {
      expect(
        menuChoiceForKey(
          entries,
          press("l", { ...modifier, shiftKey: true }),
          mac,
          shelfMenuKeys(resolveShortcuts({}, mac))
        )
      ).toStrictEqual({ kind: "newWindowLink" });
      expect(
        menuChoiceForKey(
          entries,
          press("/", modifier),
          mac,
          shelfMenuKeys(resolveShortcuts({}, mac))
        )
      ).toStrictEqual({ kind: "shortcuts" });
    }
  });

  it("shows Keyboard Shortcuts for a / that needs Shift, as Ctrl+Shift+7 types it on a German layout", () => {
    for (const [mac, modifier, entries] of [
      [true, { metaKey: true }, shelfMenu()],
      [
        false,
        { ctrlKey: true },
        shelfMenu({ floatOnTop: false, menuBar: false }),
      ],
    ] as const) {
      expect(
        menuChoiceForKey(
          entries,
          { ...press("/", { ...modifier, shiftKey: true }), code: "Digit7" },
          mac,
          shelfMenuKeys(resolveShortcuts({}, mac))
        )
      ).toStrictEqual({ kind: "shortcuts" });
    }
  });
});

describe(pressesAccelerator, () => {
  it("takes punctuation typed with Shift for its key without Shift, and still needs Shift where the key shows it", () => {
    const german = {
      ...press("/", { metaKey: true, shiftKey: true }),
      code: "Digit7",
    };

    const question = {
      ...press("?", { metaKey: true, shiftKey: true }),
      code: "Slash",
    };

    const slash = { ...press("/", { metaKey: true }), code: "Slash" };

    expect(pressesAccelerator(german, "CommandOrControl+/", true)).toBeTruthy();
    expect(
      pressesAccelerator(question, "Shift+CommandOrControl+/", true)
    ).toBeTruthy();
    expect(
      pressesAccelerator(question, "CommandOrControl+/", true)
    ).toBeFalsy();
    expect(
      pressesAccelerator(slash, "Shift+CommandOrControl+/", true)
    ).toBeFalsy();
  });

  it("takes + typed with Shift for a saved Plus key, as Windows records Ctrl+Plus and its menu answers it", () => {
    const shifted = {
      ...press("+", { ctrlKey: true, shiftKey: true }),
      code: "Equal",
    };

    const keypad = { ...press("+", { ctrlKey: true }), code: "NumpadAdd" };
    const equal = { ...press("=", { ctrlKey: true }), code: "Equal" };

    expect(
      pressesAccelerator(shifted, "CommandOrControl+Plus", false)
    ).toBeTruthy();
    expect(
      pressesAccelerator(keypad, "CommandOrControl+Plus", false)
    ).toBeTruthy();
    expect(
      pressesAccelerator(equal, "CommandOrControl+Plus", false)
    ).toBeFalsy();
    expect(
      pressesAccelerator(shifted, "Shift+CommandOrControl+Plus", false)
    ).toBeTruthy();
    expect(
      pressesAccelerator(keypad, "Shift+CommandOrControl+Plus", false)
    ).toBeFalsy();
  });
});

describe(isAppChord, () => {
  it("takes every key held with ⌘ on a Mac, and with Ctrl elsewhere", () => {
    expect(
      isAppChord(press("d", { metaKey: true, shiftKey: true }), true)
    ).toBeTruthy();
    expect(isAppChord(press("z", { ctrlKey: true }), false)).toBeTruthy();
    expect(isAppChord(press("ArrowUp", { metaKey: true }), true)).toBeTruthy();
  });

  it("leaves plain keys, the other system's modifier and a lone modifier to the menu", () => {
    expect(isAppChord(press("d"), true)).toBeFalsy();
    expect(isAppChord(press(" "), false)).toBeFalsy();
    expect(isAppChord(press("d", { ctrlKey: true }), true)).toBeFalsy();
    expect(isAppChord(press("d", { metaKey: true }), false)).toBeFalsy();
    expect(isAppChord(press("Meta", { metaKey: true }), true)).toBeFalsy();
  });
});

describe(isBarePress, () => {
  it("takes a lone arrow, and not one held with a modifier, which may be a shortcut", () => {
    expect(isBarePress(press("ArrowRight"))).toBeTruthy();
    expect(isBarePress(press("ArrowRight", { ctrlKey: true }))).toBeFalsy();
    expect(
      isBarePress(press("ArrowLeft", { altKey: true, metaKey: true }))
    ).toBeFalsy();
    expect(isBarePress(press("ArrowLeft", { shiftKey: true }))).toBeFalsy();
  });
});
