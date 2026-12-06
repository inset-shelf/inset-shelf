import { z } from "zod";

import { TAP_MODIFIERS } from "./double-tap";
import type { TapModifier } from "./double-tap";
import { keyText } from "./shortcut";

/**
 * The shortcuts a user can change in Keyboard Shortcuts (⌘/). Each has a
 * default; settings.json keeps only the ones changed. The two global ones
 * work in every app and can also be a double tap of a modifier; the rest
 * are the app menu's keys, which need ⌘ (Ctrl elsewhere).
 */
export const SHORTCUT_IDS = [
  "captureSelection",
  "writeOnCapture",
  "toggleShelf",
  "attachFiles",
  "takeScreenshot",
  "newNote",
  "newSection",
  "newDrawing",
  "newWindowLink",
  "find",
  "commandPalette",
  "copyDetails",
  "copyAsList",
  "open",
  "openArchive",
  "previousSection",
  "nextSection",
  "description",
  "steps",
  "due",
  "settings",
  "shortcuts",
] as const;

export const ShortcutIdSchema = z.enum(SHORTCUT_IDS);

export type ShortcutId = z.output<typeof ShortcutIdSchema>;

/**
 * `global` keys work while another app is in front; `app` keys while Inset Shelf is.
 * `afterCapture` keys work only right after the capture keys saved a selection, while
 * its notice shows: a single tap of a modifier, or a key combination as a global one.
 */
export type ShortcutScope = "global" | "app" | "afterCapture";

export interface ShortcutDefinition {
  readonly label: string;
  readonly scope: ShortcutScope;
  /** An Electron accelerator, a double tap such as "DoubleShift", a single tap such as "Shift"; null for none. */
  readonly default: string | null;
  /** Only on macOS, where Inset can show its notice without taking the keyboard; elsewhere it has no keys. */
  readonly macOnly?: boolean;
}

export const SHORTCUTS: Readonly<Record<ShortcutId, ShortcutDefinition>> = {
  attachFiles: {
    default: "Shift+CommandOrControl+U",
    label: "Attach files",
    scope: "app",
  },
  captureSelection: {
    default: "DoubleShift",
    label: "Save the selected text or files, or open Quick Capture",
    scope: "global",
  },
  commandPalette: {
    default: "CommandOrControl+K",
    label: "Command palette",
    scope: "app",
  },
  copyAsList: {
    default: "Shift+CommandOrControl+C",
    label: "Copy as list",
    scope: "app",
  },
  copyDetails: {
    default: "Alt+CommandOrControl+C",
    label: "Copy with details",
    scope: "app",
  },
  description: {
    default: "CommandOrControl+D",
    label: "Description",
    scope: "app",
  },
  due: { default: "Shift+CommandOrControl+D", label: "Due", scope: "app" },
  find: {
    default: "CommandOrControl+F",
    label: "Search (try due:today)",
    scope: "app",
  },
  newDrawing: {
    default: "Alt+CommandOrControl+N",
    label: "New drawing",
    scope: "app",
  },
  newNote: { default: "CommandOrControl+N", label: "New note", scope: "app" },
  newSection: {
    default: "Shift+CommandOrControl+N",
    label: "New section",
    scope: "app",
  },
  newWindowLink: {
    default: "Shift+CommandOrControl+L",
    label: "New window link",
    scope: "app",
  },
  nextSection: {
    default: "Alt+CommandOrControl+Down",
    label: "Move the selected item to the section below",
    scope: "app",
  },
  open: {
    default: "CommandOrControl+O",
    label: "Open, or annotate an image",
    scope: "app",
  },
  openArchive: {
    default: "Shift+CommandOrControl+A",
    label: "Open Archive",
    scope: "app",
  },
  previousSection: {
    default: "Alt+CommandOrControl+Up",
    label: "Move the selected item to the section above",
    scope: "app",
  },
  settings: { default: "CommandOrControl+,", label: "Settings", scope: "app" },
  shortcuts: {
    default: "CommandOrControl+/",
    label: "Keyboard Shortcuts",
    scope: "app",
  },
  steps: {
    default: "Shift+CommandOrControl+S",
    label: "Next steps",
    scope: "app",
  },
  takeScreenshot: {
    default: "Shift+CommandOrControl+P",
    label: "Take a screenshot",
    scope: "app",
  },
  toggleShelf: {
    default: "Control+Alt+S",
    label: "Show or hide the shelf",
    scope: "global",
  },
  // Issue #167, direction D: none by default, so the capture keys open Quick Capture as they always did.
  writeOnCapture: {
    default: null,
    label: "Write a note on the last capture",
    macOnly: true,
    scope: "afterCapture",
  },
};

export const GLOBAL_SHORTCUT_IDS = SHORTCUT_IDS.filter(
  (id) => SHORTCUTS[id].scope === "global"
);

/** Each shortcut's keys; null when the user removed them. */
export type ShortcutMap = Readonly<Record<ShortcutId, string | null>>;

/** What settings.json keeps: only the shortcuts that differ from their default, null for removed. */
export const ShortcutOverridesSchema = z
  .record(z.string().max(40), z.string().max(80).nullable())
  .catch({});

export type ShortcutOverrides = z.output<typeof ShortcutOverridesSchema>;

/** What the shelf shows in Keyboard Shortcuts. */
export interface ShortcutsView {
  readonly keys: ShortcutMap;
  /** Global shortcuts that are set but could not be registered: another app holds them. */
  readonly unavailable: readonly ShortcutId[];
}

const TAP_PREFIX = "Double";

export const tapBinding = (modifier: TapModifier): string =>
  `${TAP_PREFIX}${modifier}`;

/** The modifier a double tap binding stands for, or null for a key combination. */
export const tapOf = (binding: string): TapModifier | null => {
  if (!binding.startsWith(TAP_PREFIX)) {
    return null;
  }

  const modifier = binding.slice(TAP_PREFIX.length);

  return TAP_MODIFIERS.find((candidate) => candidate === modifier) ?? null;
};

/** The modifier a single tap binding stands for ("Shift"), or null for any other binding. */
export const loneTapOf = (binding: string): TapModifier | null =>
  TAP_MODIFIERS.find((candidate) => candidate === binding) ?? null;

const TAP_TEXT: Readonly<Record<TapModifier, readonly [string, string]>> = {
  Alt: ["⌥", "Alt"],
  Command: ["⌘", "Win"],
  Control: ["⌃", "Ctrl"],
  Shift: ["⇧", "Shift"],
};

/** Keys as this system writes them: "⇧ ⇧" or "Shift Shift" for a double tap, "⇧" for a single one, "⌥⌘N" or "Ctrl+Alt+N" otherwise. */
export const bindingText = (binding: string, mac: boolean): string => {
  const lone = loneTapOf(binding);

  if (lone !== null) {
    return TAP_TEXT[lone][mac ? 0 : 1];
  }

  const tap = tapOf(binding);

  if (tap === null) {
    return keyText(binding, mac);
  }

  const name = TAP_TEXT[tap][mac ? 0 : 1];

  return `${name} ${name}`;
};

const MODIFIER_ORDER = [
  "Control",
  "Alt",
  "Shift",
  "Command",
  "CommandOrControl",
] as const;

type Modifier = (typeof MODIFIER_ORDER)[number];

const isModifier = (part: string): part is Modifier =>
  MODIFIER_ORDER.some((modifier) => modifier === part);

const NAMED_KEYS = new Set([
  "Up",
  "Down",
  "Left",
  "Right",
  "Space",
  "Backspace",
  "Delete",
  "Home",
  "End",
  "PageUp",
  "PageDown",
  "Plus",
  ...Array.from({ length: 12 }, (_, index) => `F${index + 1}`),
]);

const PUNCTUATION = new Set([
  ",",
  ".",
  "/",
  ";",
  "'",
  "[",
  "]",
  "\\",
  "-",
  "=",
  "`",
]);

const isKey = (part: string): boolean =>
  /^[A-Z0-9]$/u.test(part) || NAMED_KEYS.has(part) || PUNCTUATION.has(part);

interface Combination {
  readonly modifiers: ReadonlySet<Modifier>;
  readonly key: string;
}

const parseCombination = (binding: string): Combination | null => {
  const parts = binding.split("+");
  const key = parts.at(-1) ?? "";
  const modifiers = parts.slice(0, -1);

  if (!isKey(key) || !modifiers.every(isModifier)) {
    return null;
  }

  const set = new Set(modifiers);

  return set.size === modifiers.length ? { key, modifiers: set } : null;
};

const writeCombination = (combination: Combination): string =>
  [
    ...MODIFIER_ORDER.filter((modifier) => combination.modifiers.has(modifier)),
    combination.key,
  ].join("+");

/** Windows reports the shifted character (< for Shift+,), so such a menu key can't be told apart. */
const shiftedPunctuationProblem = (
  combination: Combination,
  scope: ShortcutScope,
  mac: boolean
): string | null =>
  scope === "app" &&
  !mac &&
  combination.modifiers.has("Shift") &&
  (PUNCTUATION.has(combination.key) || combination.key === "Plus")
    ? `Shift can’t go with ${combination.key} on Windows. Use Alt, or another key.`
    : null;

/** Why a binding can't be used for this scope, or null when it can. */
/** Why a single or double tap can't be used for this scope, or null when it can; undefined for keys that are no tap. */
const tapProblem = (
  binding: string,
  scope: ShortcutScope,
  mac: boolean
): string | null | undefined => {
  if (loneTapOf(binding) !== null) {
    return scope === "afterCapture"
      ? null
      : "A single tap only works for writing a note on the last capture.";
  }

  const tap = tapOf(binding);

  if (tap === null) {
    return undefined;
  }

  if (scope === "app") {
    return "A double tap only works for the shortcuts that work in every app.";
  }

  if (scope === "afterCapture") {
    return "A double tap starts a capture. Tap one key once, or press a key combination.";
  }

  return tap === "Command" && !mac
    ? "A double tap on the Windows key opens Start. Choose another key."
    : null;
};

const fitProblem = (
  binding: string,
  scope: ShortcutScope,
  mac: boolean
): string | null => {
  const tapped = tapProblem(binding, scope, mac);

  if (tapped !== undefined) {
    return tapped;
  }

  const combination = parseCombination(binding);

  if (combination === null) {
    return "These keys can’t be used as a shortcut.";
  }

  const { modifiers } = combination;

  const shifted = shiftedPunctuationProblem(combination, scope, mac);

  if (shifted !== null) {
    return shifted;
  }

  if (scope === "app") {
    return modifiers.has("CommandOrControl") &&
      !modifiers.has("Control") &&
      !modifiers.has("Command")
      ? null
      : `Use ${mac ? "⌘" : "Ctrl"} in this shortcut, with ${mac ? "⇧ or ⌥" : "Shift or Alt"} if you like.`;
  }

  if (modifiers.has("CommandOrControl") || (modifiers.has("Command") && !mac)) {
    return "These keys can’t be used as a shortcut.";
  }

  return modifiers.has("Control") ||
    modifiers.has("Alt") ||
    modifiers.has("Command")
    ? null
    : `Use ${mac ? "⌃, ⌥ or ⌘" : "Ctrl or Alt"} in this shortcut, or tap a modifier twice.`;
};

/** A binding written the one way it is stored and compared; null if it isn't a binding at all. */
export const normalizeBinding = (binding: string): string | null => {
  if (tapOf(binding) !== null || loneTapOf(binding) !== null) {
    return binding;
  }

  const combination = parseCombination(binding);

  return combination === null ? null : writeCombination(combination);
};

/** What ⌘ means on this system: Command on a Mac, Control elsewhere. */
const primaryOf = (mac: boolean): "Command" | "Control" =>
  mac ? "Command" : "Control";

/** The same keys whichever way they are written: ⌘ is CommandOrControl on a Mac, Ctrl elsewhere. */
const identity = (binding: string, mac: boolean): string => {
  const combination = parseCombination(binding);

  if (combination === null) {
    return binding;
  }

  const modifiers = new Set(
    [...combination.modifiers].map((modifier) =>
      modifier === "CommandOrControl" ? primaryOf(mac) : modifier
    )
  );

  return writeCombination({ key: combination.key, modifiers });
};

/** Keys the shelf keeps for itself: they can't be given to another action. */
export const reservedKeys = (
  mac: boolean
): readonly { readonly keys: string; readonly label: string }[] => [
  { keys: "CommandOrControl+Z", label: "Undo" },
  { keys: mac ? "Shift+CommandOrControl+Z" : "Control+Y", label: "Redo" },
  { keys: "CommandOrControl+X", label: "Cut" },
  { keys: "CommandOrControl+C", label: "Copy" },
  { keys: "CommandOrControl+V", label: "Paste" },
  { keys: "CommandOrControl+A", label: "Select all" },
  { keys: "CommandOrControl+W", label: "Close" },
  { keys: "CommandOrControl+Enter", label: "Save to the shelf" },
  ...(mac
    ? [
        { keys: "CommandOrControl+Q", label: "Quit" },
        { keys: "CommandOrControl+H", label: "Hide Inset Shelf" },
        { keys: "Alt+CommandOrControl+H", label: "Hide Others" },
        { keys: "Shift+Command+3", label: "macOS screenshots" },
        { keys: "Shift+Command+4", label: "macOS screenshots" },
        { keys: "Shift+Command+5", label: "macOS screenshots" },
      ]
    : [{ keys: "Control+Q", label: "Quit" }]),
];

/** A map with every shortcut, each picked by `pick`; listed out so none can be missed. */
const mapShortcuts = (
  pick: (id: ShortcutId) => string | null
): ShortcutMap => ({
  attachFiles: pick("attachFiles"),
  captureSelection: pick("captureSelection"),
  commandPalette: pick("commandPalette"),
  copyAsList: pick("copyAsList"),
  copyDetails: pick("copyDetails"),
  description: pick("description"),
  due: pick("due"),
  find: pick("find"),
  newDrawing: pick("newDrawing"),
  newNote: pick("newNote"),
  newSection: pick("newSection"),
  newWindowLink: pick("newWindowLink"),
  nextSection: pick("nextSection"),
  open: pick("open"),
  openArchive: pick("openArchive"),
  previousSection: pick("previousSection"),
  settings: pick("settings"),
  shortcuts: pick("shortcuts"),
  steps: pick("steps"),
  takeScreenshot: pick("takeScreenshot"),
  toggleShelf: pick("toggleShelf"),
  writeOnCapture: pick("writeOnCapture"),
});

/** Shortcuts whose defaults came after people saved their own keys, which may already use them. */
const NEWER_DEFAULTS = ["attachFiles", "commandPalette"] as const;

/** Each shortcut's keys: the stored ones where they can be used, else the default. */
export const resolveShortcuts = (
  overrides: ShortcutOverrides,
  mac: boolean
): ShortcutMap => {
  const resolved = resolveStored(overrides, mac);

  // A newer default stays unassigned where someone already gave its keys to another action.
  const taken = NEWER_DEFAULTS.filter((id) => {
    const binding = resolved[id];

    return (
      !Object.hasOwn(overrides, id) &&
      binding !== null &&
      SHORTCUT_IDS.some(
        (other) =>
          other !== id &&
          resolved[other] !== null &&
          identity(resolved[other] ?? "", mac) === identity(binding, mac)
      )
    );
  });

  return taken.length === 0
    ? resolved
    : { ...resolved, ...Object.fromEntries(taken.map((id) => [id, null])) };
};

const resolveStored = (
  overrides: ShortcutOverrides,
  mac: boolean
): ShortcutMap =>
  mapShortcuts((id) => {
    const fallback = SHORTCUTS[id].default;

    // Shown and kept only where it works.
    if (SHORTCUTS[id].macOnly === true && !mac) {
      return null;
    }

    if (!Object.hasOwn(overrides, id)) {
      return fallback;
    }

    const stored = overrides[id];

    if (stored === null || stored === undefined) {
      return null;
    }

    const binding = normalizeBinding(stored);

    return binding !== null &&
      fitProblem(binding, SHORTCUTS[id].scope, mac) === null
      ? binding
      : fallback;
  });

/** The overrides without one shortcut's: it goes back to its default. */
const without = (
  overrides: ShortcutOverrides,
  id: ShortcutId
): ShortcutOverrides =>
  Object.fromEntries(Object.entries(overrides).filter(([key]) => key !== id));

/** The shortcut or reserved key that already uses these keys, as its label; null when they are free. */
const holderOf = (
  id: ShortcutId,
  binding: string,
  keys: ShortcutMap,
  mac: boolean
): string | null => {
  const wanted = identity(binding, mac);

  const reserved = reservedKeys(mac).find(
    (candidate) => identity(candidate.keys, mac) === wanted
  );

  if (reserved !== undefined) {
    return reserved.label;
  }

  // The drawing's Duplicate always answers to ⌘D, so no other action may take it.
  if (id !== "description" && identity("CommandOrControl+D", mac) === wanted) {
    return "Duplicate in the drawing";
  }

  const other = SHORTCUT_IDS.find((candidate) => {
    const held = keys[candidate];

    return candidate !== id && held !== null && identity(held, mac) === wanted;
  });

  return other === undefined ? null : SHORTCUTS[other].label;
};

export type ShortcutChange =
  | {
      readonly ok: true;
      readonly keys: ShortcutMap;
      readonly overrides: ShortcutOverrides;
    }
  | { readonly ok: false; readonly message: string };

/**
 * Gives a shortcut new keys (null removes them). Refused when the keys
 * don't suit the shortcut or something else already uses them. Keys equal
 * to the default are stored as no change at all.
 */
export const changeShortcut = (
  overrides: ShortcutOverrides,
  id: ShortcutId,
  binding: string | null,
  mac: boolean
): ShortcutChange => {
  const keys = resolveShortcuts(overrides, mac);

  if (binding === null) {
    return {
      keys: { ...keys, [id]: null },
      ok: true,
      overrides: { ...overrides, [id]: null },
    };
  }

  const normal = normalizeBinding(binding);

  if (normal === null) {
    return { message: "These keys can’t be used as a shortcut.", ok: false };
  }

  const problem = fitProblem(normal, SHORTCUTS[id].scope, mac);

  if (problem !== null) {
    return { message: problem, ok: false };
  }

  const holder = holderOf(id, normal, keys, mac);

  if (holder !== null) {
    return {
      message: `${bindingText(normal, mac)} is already used by ${holder}.`,
      ok: false,
    };
  }

  return {
    keys: { ...keys, [id]: normal },
    ok: true,
    overrides:
      normal === SHORTCUTS[id].default
        ? without(overrides, id)
        : { ...overrides, [id]: normal },
  };
};

/** Puts one shortcut back to its default, or every one (null). */
export const resetShortcut = (
  overrides: ShortcutOverrides,
  id: ShortcutId | null,
  mac: boolean
): ShortcutChange => {
  if (id === null) {
    return { keys: resolveShortcuts({}, mac), ok: true, overrides: {} };
  }

  const rest = without(overrides, id);
  const fallback = SHORTCUTS[id].default;

  // Another shortcut may have taken the default's keys meanwhile.
  const holder =
    fallback === null
      ? null
      : holderOf(id, fallback, resolveShortcuts(rest, mac), mac);

  if (holder !== null && fallback !== null) {
    return {
      message: `${bindingText(fallback, mac)} is now used by ${holder}. Change that one first.`,
      ok: false,
    };
  }

  return { keys: resolveShortcuts(rest, mac), ok: true, overrides: rest };
};

/** The parts of a KeyboardEvent the recorder reads. */
export interface RecordedPress {
  readonly key: string;
  readonly code: string;
  readonly metaKey: boolean;
  readonly ctrlKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
}

const CODE_KEYS = new Map([
  ["Comma", ","],
  ["Period", "."],
  ["Slash", "/"],
  ["Semicolon", ";"],
  ["Quote", "'"],
  ["BracketLeft", "["],
  ["BracketRight", "]"],
  ["Backslash", "\\"],
  ["Minus", "-"],
  ["Equal", "="],
  ["Backquote", "`"],
  ["Space", "Space"],
]);

const DOM_KEYS = new Map([
  ["ArrowUp", "Up"],
  ["ArrowDown", "Down"],
  ["ArrowLeft", "Left"],
  ["ArrowRight", "Right"],
  [" ", "Space"],
  ["Backspace", "Backspace"],
  ["Delete", "Delete"],
  ["Home", "Home"],
  ["End", "End"],
  ["PageUp", "PageUp"],
  ["PageDown", "PageDown"],
  ["+", "Plus"],
]);

const MODIFIER_DOM_KEYS = new Set([
  "Shift",
  "Control",
  "Alt",
  "Meta",
  "AltGraph",
  "CapsLock",
  "Fn",
  "OS",
]);

/** The accelerator's key for a press: the letter on the key, else the key's place for ⌥ and ⇧ punctuation. */
const pressedKey = (press: RecordedPress): string | null => {
  const named = DOM_KEYS.get(press.key);

  if (named !== undefined) {
    return named;
  }

  if (/^F(?:[1-9]|1[0-2])$/u.test(press.key)) {
    return press.key;
  }

  if (/^[a-z0-9]$/iu.test(press.key)) {
    return press.key.toUpperCase();
  }

  // ⌥ on a Mac types ç for C, and ⇧ types ? for /: the key's place says which key it was.
  const place = /^(?:Key(?<letter>[A-Z])|Digit(?<digit>[0-9]))$/u.exec(
    press.code
  );

  if (place?.groups !== undefined) {
    return place.groups.letter ?? place.groups.digit ?? null;
  }

  if (PUNCTUATION.has(press.key) && !press.shiftKey) {
    return press.key;
  }

  return CODE_KEYS.get(press.code) ?? null;
};

export type RecordedKeys =
  /** Only modifiers so far: wait for a key, or a double tap. */
  | { readonly kind: "waiting" }
  | { readonly kind: "cancel" }
  | { readonly kind: "remove" }
  | { readonly kind: "keys"; readonly binding: string };

/** The modifiers held for a press, as the shortcut writes them. */
const pressedModifiers = (
  press: RecordedPress,
  key: string,
  scope: ShortcutScope,
  mac: boolean
): ReadonlySet<Modifier> => {
  const modifiers = new Set<Modifier>();

  // Windows menu keys can't tell Ctrl+Plus from Ctrl+Shift+Plus; a + typed with Shift (US ⇧=) is Ctrl+Plus.
  const typedPlus = !mac && scope === "app" && key === "Plus";

  if (press.shiftKey && !typedPlus) {
    modifiers.add("Shift");
  }

  if (press.altKey) {
    modifiers.add("Alt");
  }

  const primary = mac ? press.metaKey : press.ctrlKey;
  const secondary = mac ? press.ctrlKey : press.metaKey;

  if (primary) {
    modifiers.add(scope === "app" ? "CommandOrControl" : primaryOf(mac));
  }

  if (secondary) {
    // ⌃ on a Mac; the Windows key elsewhere, which no shortcut may use.
    modifiers.add(mac ? "Control" : "Command");
  }

  return modifiers;
};

/**
 * What a key press means while a shortcut is being recorded: Escape alone
 * stops, ⌫ alone removes the shortcut, anything else with its modifiers is
 * the new shortcut (checked by changeShortcut). On a Mac ⌘ is written
 * CommandOrControl for the app's own keys, as the menus write it.
 */
export const recordPress = (
  press: RecordedPress,
  scope: ShortcutScope,
  mac: boolean
): RecordedKeys => {
  if (MODIFIER_DOM_KEYS.has(press.key)) {
    return { kind: "waiting" };
  }

  const plain =
    !press.metaKey && !press.ctrlKey && !press.altKey && !press.shiftKey;

  if (plain && press.key === "Escape") {
    return { kind: "cancel" };
  }

  if (plain && (press.key === "Backspace" || press.key === "Delete")) {
    return { kind: "remove" };
  }

  const key = pressedKey(press) ?? press.key;
  const modifiers = pressedModifiers(press, key, scope, mac);

  return { binding: writeCombination({ key, modifiers }), kind: "keys" };
};
