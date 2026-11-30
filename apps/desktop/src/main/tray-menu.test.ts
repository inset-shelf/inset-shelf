import { describe, expect, it } from "vite-plus/test";

import { trayMenu, trayTooltip } from "./tray-menu";
import type { TrayItem, TrayModel } from "./tray-menu";

const base: TrayModel = {
  setUpPermissions: false,
  shelfVisible: false,
  keys: {
    settings: "CommandOrControl+,",
    shortcuts: "CommandOrControl+/",
    toggleShelf: "Control+Alt+S",
  },
  update: { kind: "idle" },
  version: "0.1.900",
};

const names = (items: readonly TrayItem[]): string[] =>
  items.map((item) => {
    if (item.kind === "separator") {
      return "---";
    }

    if (item.kind === "label") {
      return `(${item.label})`;
    }

    return item.kind === "role" ? `[${item.role}]` : item.label;
  });

describe(trayMenu, () => {
  it("lists the app's actions, the version and its update, then About and Quit", () => {
    expect(names(trayMenu(base))).toStrictEqual([
      "Show Inset Shelf",
      "---",
      "Settings…",
      "Keyboard Shortcuts",
      "Getting Started",
      "Show Me Around",
      "What’s New",
      "---",
      "(Version 0.1.900)",
      "Check for Updates…",
      "---",
      "[about]",
      "[quit]",
    ]);
  });

  it("offers the restart once an update is ready", () => {
    expect(
      trayMenu({ ...base, update: { kind: "ready", version: "0.1.901" } })
    ).toContainEqual({
      action: "restartToUpdate",
      kind: "item",
      label: "Restart to Update to v0.1.901",
    });
  });

  it("offers the download once a check found an update", () => {
    expect(
      trayMenu({ ...base, update: { kind: "available", version: "0.1.901" } })
    ).toContainEqual({
      action: "downloadUpdate",
      kind: "item",
      label: "Download Update to v0.1.901…",
    });
  });

  it("shows a download in progress as a disabled line", () => {
    expect(
      names(
        trayMenu({
          ...base,
          update: {
            channel: "stable",
            kind: "downloading",
            percent: 42,
            version: "0.1.901",
          },
        })
      )
    ).toContain("(Downloading v0.1.901… 42%)");
  });

  it("offers Set Up Permissions… after Settings… on macOS", () => {
    const labels = names(trayMenu({ ...base, setUpPermissions: true }));

    expect(labels.indexOf("Set Up Permissions…")).toBe(
      labels.indexOf("Settings…") + 1
    );
    expect(names(trayMenu(base))).not.toContain("Set Up Permissions…");
  });

  it("names the action that the shelf's state allows", () => {
    expect(trayMenu({ ...base, shelfVisible: true })[0]).toMatchObject({
      label: "Hide Inset Shelf",
    });
  });

  it("shows the user's keys, and none where there are none or they are a double tap", () => {
    expect(trayMenu(base)[0]).toMatchObject({ accelerator: "Control+Alt+S" });
    expect(
      trayMenu({
        ...base,
        keys: { ...base.keys, toggleShelf: "Alt+Shift+K" },
      })[0]
    ).toMatchObject({ accelerator: "Alt+Shift+K" });
    expect(
      trayMenu({ ...base, keys: { ...base.keys, toggleShelf: null } })[0]
    ).not.toHaveProperty("accelerator");
    expect(
      trayMenu({
        ...base,
        keys: { ...base.keys, toggleShelf: "DoubleControl" },
      })[0]
    ).not.toHaveProperty("accelerator");
  });
});

describe(trayTooltip, () => {
  it("names the app and its shortcut", () => {
    expect(trayTooltip(true, "Control+Alt+S")).toBe("Inset Shelf (⌃⌥S)");
    expect(trayTooltip(false, "DoubleAlt")).toBe("Inset Shelf (Alt Alt)");
    expect(trayTooltip(true, null)).toBe("Inset Shelf");
  });
});
