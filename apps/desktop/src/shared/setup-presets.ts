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
 * The keys setup offers for Show or hide the shelf: the default, and one
 * that JetBrains IDEs leave free (their Settings open with Ctrl+Alt+S on
 * Windows and Linux).
 */
export const SetupShelfKeysSchema = z.enum(["Control+Alt+S", "Control+Alt+K"]);

export type SetupShelfKeys = z.output<typeof SetupShelfKeysSchema>;

export interface ShortcutPreset {
  readonly captureSelection: "DoubleShift" | "DoubleControl" | "DoubleAlt";
  readonly toggleShelf: SetupShelfKeys;
}

/**
 * Each IDE's shortcuts, checked against its default keymaps (issue #209).
 * VS Code and its forks have no double-tap shortcuts, and leave Ctrl+Alt+S
 * (⌃⌥S) free. JetBrains IDEs answer Double Shift with Search Everywhere and
 * Double Ctrl with Run Anything, and open Settings with Ctrl+Alt+S on
 * Windows; Double Alt (⌥) and Ctrl+Alt+K (⌃⌥K) are free there on both
 * systems, so both get the same keys.
 */
export const IDE_PRESETS: Readonly<Record<Ide, ShortcutPreset>> = {
  jetbrains: { captureSelection: "DoubleAlt", toggleShelf: "Control+Alt+K" },
  other: { captureSelection: "DoubleShift", toggleShelf: "Control+Alt+S" },
  vscode: { captureSelection: "DoubleShift", toggleShelf: "Control+Alt+S" },
};

/**
 * Both shortcuts set to an IDE's keys, with Keyboard Shortcuts' checks:
 * refused, with why, when either can't take them. The shelf's keys go
 * first when they leave Ctrl+Alt+S, then the capture keys, so neither
 * meets the other's old keys on the way.
 */
export const presetChange = (
  overrides: ShortcutOverrides,
  ide: Ide,
  mac: boolean
): ShortcutChange => {
  const preset = IDE_PRESETS[ide];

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
