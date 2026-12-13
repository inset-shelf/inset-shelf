import { z } from "zod";

import { changeShortcut } from "./keybindings";
import type { ShortcutChange, ShortcutOverrides } from "./keybindings";

/** Setup's "What do you mostly do?": only software development goes on to ask for an IDE. */
export const WorkSchema = z.enum(["development", "product", "other"]);

export type Work = z.output<typeof WorkSchema>;

/** Setup's "Which IDE do you use?": the IDE's own keys decide the shortcuts' defaults. */
export const IdeSchema = z.enum(["vscode", "jetbrains", "other"]);

export type Ide = z.output<typeof IdeSchema>;

/**
 * The keys setup offers for Show or hide the shelf: the default, and on
 * Windows one that JetBrains IDEs leave free, since their plugins use every
 * Ctrl+Alt+letter there (Settings is Ctrl+Alt+S, Commit and Push
 * Ctrl+Alt+K). On a Mac, ⌥⇧K types a character, so it isn't offered there.
 */
export const SetupShelfKeysSchema = z.enum(["Control+Alt+S", "Alt+Shift+K"]);

export type SetupShelfKeys = z.output<typeof SetupShelfKeysSchema>;

export interface ShortcutPreset {
  readonly captureSelection: "DoubleShift" | "DoubleControl" | "DoubleAlt";
  readonly toggleShelf: SetupShelfKeys;
}

const DEFAULTS: ShortcutPreset = {
  captureSelection: "DoubleShift",
  toggleShelf: "Control+Alt+S",
};

/**
 * Each IDE's shortcuts, checked against its default keymaps, plugins
 * included (issue #209). VS Code and its forks have no double-tap
 * shortcuts and leave Ctrl+Alt+S (⌃⌥S) free. JetBrains IDEs answer Double
 * Shift with Search Everywhere and Double Ctrl with Run Anything, but leave
 * Double Alt (⌥) free. On Windows they use Ctrl+Alt+S for Settings, so the
 * shelf gets Shift+Alt+K; on a Mac their keys use ⌘⌥, so ⌃⌥S stays.
 */
export const idePreset = (ide: Ide, mac: boolean): ShortcutPreset =>
  ide === "jetbrains"
    ? {
        captureSelection: "DoubleAlt",
        toggleShelf: mac ? "Control+Alt+S" : "Alt+Shift+K",
      }
    : DEFAULTS;

/**
 * Both shortcuts set to an IDE's keys, with Keyboard Shortcuts' checks:
 * refused, with why, when either can't take them. The shelf's keys change
 * first, then the capture keys.
 */
export const presetChange = (
  overrides: ShortcutOverrides,
  ide: Ide,
  mac: boolean
): ShortcutChange => {
  const preset = idePreset(ide, mac);

  const shelf = changeShortcut(
    overrides,
    "toggleShelf",
    preset.toggleShelf,
    mac
  );

  if (!shelf.ok) {
    return shelf;
  }

  return changeShortcut(
    shelf.overrides,
    "captureSelection",
    preset.captureSelection,
    mac
  );
};
