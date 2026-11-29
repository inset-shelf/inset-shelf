import { describe, expect, it } from "vite-plus/test";

import {
  GLOBAL_SHORTCUT_IDS,
  resolveShortcuts,
  SHORTCUT_IDS,
} from "./keybindings";
import { shortcutSheet } from "./shortcuts";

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
      ).toStrictEqual([...GLOBAL_SHORTCUT_IDS]);
    }
  });

  it("writes the clicks that pick several items as each system names them", () => {
    expect([pickSeveral(true), pickSeveral(false)]).toStrictEqual([
      ["⌘-click", "⇧-click"],
      ["Ctrl+click", "Shift+click"],
    ]);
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
