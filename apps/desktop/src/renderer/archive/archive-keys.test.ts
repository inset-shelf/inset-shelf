import { describe, expect, it } from "vite-plus/test";

import { archiveKeyAction } from "./archive-keys";
import type { ArchiveKeyEvent, ArchiveKeyState } from "./archive-keys";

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
  hasTarget: true,
  inOverlay: false,
  inTextContext: false,
  inTextField: false,
  isMac: true,
  ...overrides,
});

describe(archiveKeyAction, () => {
  it("asks to delete the card with Backspace or Delete, only when there is one", () => {
    expect(archiveKeyAction(keyEvent("Backspace"), baseState())).toStrictEqual({
      kind: "delete",
    });
    expect(archiveKeyAction(keyEvent("Delete"), baseState())).toStrictEqual({
      kind: "delete",
    });
    expect(
      archiveKeyAction(keyEvent("Backspace"), baseState({ hasTarget: false }))
    ).toBeNull();
  });

  it("sends a typed letter to the search field, but not Space", () => {
    expect(archiveKeyAction(keyEvent("m"), baseState())).toStrictEqual({
      kind: "search",
    });
    expect(
      archiveKeyAction(keyEvent("M", { shiftKey: true }), baseState())
    ).toStrictEqual({ kind: "search" });
    expect(archiveKeyAction(keyEvent(" "), baseState())).toBeNull();
    expect(archiveKeyAction(keyEvent("Enter"), baseState())).toBeNull();
  });

  it("never lets a modified key fall through to a plain one", () => {
    expect(
      archiveKeyAction(
        keyEvent("Backspace", { metaKey: true, shiftKey: true }),
        baseState({ isMac: true })
      )
    ).toBeNull();
    expect(
      archiveKeyAction(
        keyEvent("a", { ctrlKey: true, shiftKey: true }),
        baseState({ isMac: false })
      )
    ).toBeNull();
    expect(
      archiveKeyAction(keyEvent("a", { altKey: true }), baseState())
    ).toBeNull();
  });

  it("finds with Cmd/Ctrl+F, even inside the search field", () => {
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

  it("copies and undoes with Ctrl+C and Ctrl+Z on Windows, outside text", () => {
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
    expect(
      archiveKeyAction(
        keyEvent("a", { ctrlKey: true }),
        baseState({ isMac: false })
      )
    ).toBeNull();
  });

  it("moves with the arrows and hands Escape to the window", () => {
    expect(archiveKeyAction(keyEvent("ArrowDown"), baseState())).toStrictEqual({
      kind: "step",
      offset: 1,
    });
    expect(archiveKeyAction(keyEvent("ArrowUp"), baseState())).toStrictEqual({
      kind: "step",
      offset: -1,
    });
    expect(archiveKeyAction(keyEvent("Escape"), baseState())).toStrictEqual({
      kind: "escape",
    });
  });

  it("leaves plain keys alone in text fields, overlays and IME composition", () => {
    expect(
      archiveKeyAction(keyEvent("Backspace"), baseState({ inTextField: true }))
    ).toBeNull();
    expect(
      archiveKeyAction(keyEvent("Escape"), baseState({ inOverlay: true }))
    ).toBeNull();
    expect(
      archiveKeyAction(keyEvent("m", { isComposing: true }), baseState())
    ).toBeNull();
  });
});
