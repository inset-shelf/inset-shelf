import { ItemIdSchema } from "@shared/shelf";
import type { ItemId } from "@shared/shelf";
import { describe, expect, it } from "vite-plus/test";

import {
  archiveKeyAction,
  resolveSelectedId,
  visiblePicks,
} from "./archive-keys";
import type { ArchiveKeyEvent, ArchiveKeyState } from "./archive-keys";

const id = (n: number): ItemId =>
  ItemIdSchema.parse(`00000000-0000-4000-8000-${String(n).padStart(12, "0")}`);

const keyEvent = (
  key: string,
  overrides: Partial<ArchiveKeyEvent> = {}
): ArchiveKeyEvent => ({
  altGraph: false,
  altKey: false,
  ctrlKey: false,
  defaultPrevented: false,
  isComposing: false,
  key,
  metaKey: false,
  shiftKey: false,
  ...overrides,
});

const baseState = (
  overrides: Partial<ArchiveKeyState> = {}
): ArchiveKeyState => ({
  hasPicked: false,
  hasTargets: true,
  inOverlay: false,
  inTextContext: false,
  inTextField: false,
  isMac: true,
  ...overrides,
});

describe(resolveSelectedId, () => {
  const list = [id(1), id(2), id(3)];

  it("keeps the current selection when it is still in the filtered list", () => {
    expect(resolveSelectedId([], id(2), list)).toBe(id(2));
  });

  it("falls back to the first item when the selection disappears or is null", () => {
    expect(resolveSelectedId([], id(9), list)).toBe(id(1));
    expect(resolveSelectedId([], null, list)).toBe(id(1));
    expect(resolveSelectedId([], null, [])).toBeNull();
  });

  it("clears single selection while multiple items are picked", () => {
    expect(resolveSelectedId([id(1), id(3)], id(2), list)).toBeNull();
  });

  it("selects the one pick left after ⌘-clicking the others away", () => {
    // Apple selected, ⌘-click Berry, ⌘-click Apple: Berry is the selection, not Apple.
    expect(resolveSelectedId([id(2)], id(1), list)).toBe(id(2));
  });
});

describe(visiblePicks, () => {
  it("drops picks the search or section filter hides", () => {
    expect(visiblePicks([id(1), id(2)], [id(2), id(3)])).toStrictEqual([id(2)]);
  });
});

describe(archiveKeyAction, () => {
  it("routes plain A to restore and Backspace/Delete to delete when targets exist", () => {
    expect(archiveKeyAction(keyEvent("a"), baseState())).toStrictEqual({
      kind: "restore",
    });
    expect(archiveKeyAction(keyEvent("A"), baseState())).toStrictEqual({
      kind: "restore",
    });
    expect(archiveKeyAction(keyEvent("Backspace"), baseState())).toStrictEqual({
      kind: "delete",
    });
    expect(archiveKeyAction(keyEvent("Delete"), baseState())).toStrictEqual({
      kind: "delete",
    });
    expect(
      archiveKeyAction(keyEvent("a"), baseState({ hasTargets: false }))
    ).toBeNull();
  });

  it("never lets Shift+Cmd/Ctrl+A or other modified shortcuts fall through to restore or delete", () => {
    expect(
      archiveKeyAction(
        keyEvent("A", { metaKey: true, shiftKey: true }),
        baseState({ isMac: true })
      )
    ).toBeNull();
    expect(
      archiveKeyAction(
        keyEvent("A", { ctrlKey: true, shiftKey: true }),
        baseState({ isMac: false })
      )
    ).toBeNull();
    expect(
      archiveKeyAction(
        keyEvent("Backspace", { metaKey: true, shiftKey: true }),
        baseState({ isMac: true })
      )
    ).toBeNull();
    expect(
      archiveKeyAction(keyEvent("a", { altKey: true }), baseState())
    ).toBeNull();
  });

  it("routes Cmd/Ctrl+F to find even inside text fields", () => {
    expect(
      archiveKeyAction(
        keyEvent("f", { metaKey: true }),
        baseState({ inTextContext: true, inTextField: true, isMac: true })
      )
    ).toStrictEqual({ command: { kind: "find" }, kind: "command" });
    expect(
      archiveKeyAction(
        keyEvent("f", { ctrlKey: true }),
        baseState({ inTextContext: true, inTextField: true, isMac: false })
      )
    ).toStrictEqual({ command: { kind: "find" }, kind: "command" });
  });

  it("routes Ctrl+A/C/Z on Windows/Linux only outside text fields or selections", () => {
    expect(
      archiveKeyAction(
        keyEvent("a", { ctrlKey: true }),
        baseState({ isMac: false })
      )
    ).toStrictEqual({ command: { kind: "selectAll" }, kind: "command" });
    expect(
      archiveKeyAction(
        keyEvent("c", { ctrlKey: true }),
        baseState({ isMac: false })
      )
    ).toStrictEqual({ command: { kind: "copy" }, kind: "command" });
    expect(
      archiveKeyAction(
        keyEvent("z", { ctrlKey: true }),
        baseState({ isMac: false })
      )
    ).toStrictEqual({ command: { kind: "undo" }, kind: "command" });
    expect(
      archiveKeyAction(
        keyEvent("c", { ctrlKey: true }),
        baseState({ inTextContext: true, isMac: false })
      )
    ).toBeNull();
  });

  it("layers Escape to clear multi-selection before closing", () => {
    expect(
      archiveKeyAction(keyEvent("Escape"), baseState({ hasPicked: true }))
    ).toStrictEqual({ kind: "clearPicked" });
    expect(
      archiveKeyAction(keyEvent("Escape"), baseState({ hasPicked: false }))
    ).toStrictEqual({ kind: "close" });
  });

  it("steps selection with ArrowDown and ArrowUp", () => {
    expect(archiveKeyAction(keyEvent("ArrowDown"), baseState())).toStrictEqual({
      kind: "step",
      offset: 1,
    });
    expect(archiveKeyAction(keyEvent("ArrowUp"), baseState())).toStrictEqual({
      kind: "step",
      offset: -1,
    });
  });

  it("ignores plain keys inside text fields, overlays, or IME composition", () => {
    expect(
      archiveKeyAction(keyEvent("a"), baseState({ inTextField: true }))
    ).toBeNull();
    expect(
      archiveKeyAction(keyEvent("Escape"), baseState({ inOverlay: true }))
    ).toBeNull();
    expect(
      archiveKeyAction(keyEvent("a", { isComposing: true }), baseState())
    ).toBeNull();
  });
});
