import { describe, expect, it } from "vite-plus/test";

import { CODE_EDITORS } from "./code-editors";
import { resolveShortcuts } from "./keybindings";
import {
  isAppChord,
  itemMenu,
  menuChoiceForKey,
  pickedMenu,
  pressesAccelerator,
  sectionMenu,
  shelfMenu,
  shelfMenuKeys,
} from "./menus";
import type { MenuEntry, MenuKeyPress } from "./menus";
import {
  AttachmentIdSchema,
  emptyShelf,
  ItemIdSchema,
  SectionIdSchema,
  NO_META,
} from "./shelf";
import type { ImageItem, ShelfDoc } from "./shelf";

const uuid = (n: number) =>
  `3f1c2b9e-4a7d-4e21-9b0c-5d8e6f7a1b${String(n).padStart(2, "0")}`;

const INBOX = SectionIdSchema.parse(uuid(1));
const LATER = SectionIdSchema.parse(uuid(2));

const labels = (entries: readonly MenuEntry[]): string[] =>
  entries.map((entry) => (entry.kind === "separator" ? "---" : entry.label));

const doc: ShelfDoc = {
  ...emptyShelf(INBOX),
  items: [
    {
      ...NO_META,
      color: null,
      context: null,
      createdAt: "2026-10-22T10:00:00.000Z",
      done: true,
      captured: null,
      id: ItemIdSchema.parse(uuid(10)),
      html: null,
      kind: "text",
      links: [],
      sectionId: INBOX,
      text: "done here",
      via: "typed",
    },
  ],
  sections: [
    { id: INBOX, name: "Inbox" },
    { id: LATER, name: "Later" },
  ],
};

const image: ImageItem = {
  ...NO_META,
  color: "blue",
  context: null,
  createdAt: "2026-10-22T10:00:00.000Z",
  done: false,
  id: ItemIdSchema.parse(uuid(11)),
  image: {
    file: `${uuid(50)}.png`,
    heightPx: 300,
    pixelsPerDip: 1,
    widthPx: 480,
  },
  kind: "image",
  note: "",
  pins: [],
  sectionId: INBOX,
  source: null,
  title: null,
  via: "area",
};

describe(shelfMenu, () => {
  it("starts a section and opens Archive, Settings and Help, without listing the sections", () => {
    expect(labels(shelfMenu())).toStrictEqual([
      "New Section",
      "---",
      "Archive",
      "---",
      "Settings",
      "Help",
    ]);
  });

  it("holds Float on Top and the tutorial too where there is no menu bar", () => {
    const entries = shelfMenu({ floatOnTop: true });

    expect(labels(entries)).toStrictEqual([
      "New Section",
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
    ]);
    expect(entries[4]).toMatchObject({
      checked: true,
      choice: { kind: "setFloatOnTop", on: false },
    });
  });

  it("opens the docs from Help on every system", () => {
    for (const entries of [shelfMenu(), shelfMenu({ floatOnTop: false })]) {
      expect(entries.at(-1)).toMatchObject({ choice: { kind: "openHelp" } });
    }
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

  if (item?.kind !== "text") {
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

  it("lets an image be opened and shows its colour in the swatch row", () => {
    const entries = itemMenu(image, { ...doc, items: [image] });

    expect(labels(entries).slice(0, 5)).toStrictEqual([
      "Copy",
      "---",
      "Details",
      "Annotate",
      "Edit Caption",
    ]);
    expect(entries.find((entry) => entry.kind === "colors")).toStrictEqual({
      current: "blue",
      id: image.id,
      kind: "colors",
      label: "Colour",
    });
  });

  it("offers Copy Source only for an item that knows where it came from", () => {
    const sourced: ImageItem = {
      ...image,
      context: {
        app: "IntelliJ IDEA",
        appLink: null,
        code: null,
        title: "PaymentReconciliationService.java – backend",
        url: null,
      },
    };

    expect(labels(itemMenu(sourced, doc)).slice(0, 3)).toStrictEqual([
      "Copy",
      "Copy Source",
      "---",
    ]);
    expect(labels(itemMenu(image, doc))).not.toContain("Copy Source");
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

    expect(labels(itemMenu(item, doc))).not.toContain("Copy with Details");
    expect(labels(itemMenu(withSteps, doc)).slice(0, 2)).toStrictEqual([
      "Copy",
      "Copy with Details",
    ]);
    expect(labels(itemMenu(withAttachment, doc)).slice(0, 2)).toStrictEqual([
      "Copy",
      "Copy with Details",
    ]);
  });

  it("offers Copy with Details for a code capture with nothing more, which it copies under its file, and not for prose from the same editor", () => {
    const [item] = doc.items;

    if (item?.kind !== "text") {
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
        labels(itemMenu(from("recall.ts"), doc, true, place)).slice(0, 2)
      )
    ).toStrictEqual([
      ["Copy", "Copy with Details"],
      ["Copy", "Copy with Details"],
    ]);
    expect(labels(itemMenu(from("README.md"), doc))).not.toContain(
      "Copy with Details"
    );
  });

  it("opens a text item where it came from: its desktop app, else its page", () => {
    const [item] = doc.items;

    if (item?.kind !== "text") {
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

    if (item?.kind !== "text") {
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

    if (item?.kind !== "text") {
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

    if (item?.kind !== "text") {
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

describe(menuChoiceForKey, () => {
  const described: ImageItem = { ...image, description: "Three problems" };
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
    const plain = { ...image, id: ItemIdSchema.parse(uuid(12)) };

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
      [false, { ctrlKey: true }, shelfMenu({ floatOnTop: false })],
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
      [false, { ctrlKey: true }, shelfMenu({ floatOnTop: false })],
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
