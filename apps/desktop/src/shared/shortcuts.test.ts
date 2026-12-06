import { describe, expect, it } from "vite-plus/test";

import {
  GLOBAL_SHORTCUT_IDS,
  resolveShortcuts,
  SHORTCUT_IDS,
} from "./keybindings";
import { shortcutSheet } from "./shortcuts";

/** The Global section's own rows: the global keys, and on macOS the key that writes on the last capture (#167). */
const globalRows = (mac: boolean): readonly string[] =>
  mac
    ? ["captureSelection", "writeOnCapture", "toggleShelf"]
    : [...GLOBAL_SHORTCUT_IDS];

const pickSeveral = (mac: boolean) =>
  shortcutSheet(mac, resolveShortcuts({}, mac))
    .flatMap((group) => group.rows)
    .find((row) => row.label === "Pick several items")?.keys;

describe(shortcutSheet, () => {
  it("puts the global shortcuts first in their own section on macOS and Windows", () => {
    for (const mac of [true, false]) {
      const [first] = shortcutSheet(mac, resolveShortcuts({}, mac));

      expect(first?.title).toBe("Global");
      expect(
        first?.rows.flatMap((row) => (row.id === undefined ? [] : [row.id]))
      ).toStrictEqual(globalRows(mac));
    }
  });

  it("lists the capture keys once: pressed again while a capture notice shows they do what they always do", () => {
    for (const mac of [true, false]) {
      const [global] = shortcutSheet(
        mac,
        resolveShortcuts({ captureSelection: "Control+Alt+C" }, mac)
      );

      expect(global?.rows.map((row) => row.id)).toStrictEqual(globalRows(mac));
    }
  });

  it("writes the clicks that pick several items as each system names them", () => {
    expect([pickSeveral(true), pickSeveral(false)]).toStrictEqual([
      ["⌘-click", "⇧-click"],
      ["Ctrl+click", "Shift+click"],
    ]);
  });

  it("has a Quick Capture group after Capture, its fixed rows showing the current keys", () => {
    const groups = shortcutSheet(
      true,
      resolveShortcuts({ description: "CommandOrControl+E", due: null }, true)
    );

    const titles = groups.map((group) => group.title);

    const group = groups.find(
      (candidate) => candidate.title === "Quick Capture"
    );

    expect(titles.indexOf("Quick Capture")).toBe(titles.indexOf("Capture") + 1);
    expect(group?.rows.map((row) => row.label)).toStrictEqual([
      "Save",
      "New line",
      "Choose this note’s section",
      "Attach files",
      "Take a screenshot",
      "Add a description",
      "Add next steps",
      "Set a due date",
      "Open Inset Shelf",
      "Clear the text, then close",
    ]);
    expect(
      group?.rows.find((row) => row.label === "Add a description")
    ).toStrictEqual({
      keys: ["⌘E"],
      label: "Add a description",
    });
    expect(
      group?.rows.find((row) => row.label === "Set a due date")?.keys
    ).toStrictEqual([]);
    expect(group?.rows.find((row) => row.label === "Attach files")?.id).toBe(
      "attachFiles"
    );
  });

  it("lists every shortcut the user can change once, with the user's keys", () => {
    const rows = shortcutSheet(
      true,
      resolveShortcuts(
        {
          captureSelection: "DoubleControl",
          description: "CommandOrControl+E",
          newNote: null,
        },
        true
      )
    ).flatMap((group) => group.rows);

    expect(
      rows.flatMap((row) => (row.id === undefined ? [] : [row.id])).toSorted()
    ).toStrictEqual([...SHORTCUT_IDS].toSorted());
    expect(
      rows.find((row) => row.id === "captureSelection")?.keys
    ).toStrictEqual(["⌃ ⌃"]);
    expect(rows.find((row) => row.id === "newNote")?.keys).toStrictEqual([]);
    expect(
      rows.find((row) => row.label === "Duplicate the selection")?.keys
    ).toStrictEqual(["⌘D"]);
  });
});
