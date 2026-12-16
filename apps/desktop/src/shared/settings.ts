import { z } from "zod";

import { ShortcutOverridesSchema } from "./keybindings";
import type { PermissionId } from "./onboarding";
import { IdeSchema, WorkSchema } from "./setup-presets";

export const ICON_PLACES = ["dockAndMenuBar", "dock", "menuBar"] as const;

export type IconPlace = (typeof ICON_PLACES)[number];

/** Stable gets the deliberate releases; Nightly gets a build of each day that changed something. */
export const UPDATE_CHANNELS = ["stable", "nightly"] as const;

export type UpdateChannel = (typeof UPDATE_CHANNELS)[number];

/** The channel a build came from: nightly builds carry it in their version, as in 0.3.2-nightly.20261130.1. */
export const channelOf = (version: string): UpdateChannel =>
  version.includes("-nightly.") ? "nightly" : "stable";

export const SettingsSchema = z.object({
  /** Where the app's icon shows; menu bar only makes it an accessory app without its own menu bar. */
  iconIn: z.enum(ICON_PLACES),
  /** Copying an item checks it off, so capturing and clearing is one step. */
  markDoneOnCopy: z.boolean(),
  /** A card with each new screenshot appears beside the shelf. Off until asked for: it watches the clipboard and the screenshot folder. */
  screenshotCards: z.boolean(),
  /** A small pill says how many open items came from the window in front (src/shared/recall.ts). */
  recall: z.boolean(),
  /**
   * Titles and links of chats are looked up in other apps' private files (~/.codex/session_index.jsonl and
   * T3 Code's database under ~/.t3). Off until asked for.
   */
  chatLookups: z.boolean(),
  /** The keyboard shortcuts the user changed in Keyboard Shortcuts; the rest keep their defaults. */
  shortcuts: ShortcutOverridesSchema,
  /** The update channel the user chose; null follows the channel of the build that runs. */
  updateChannel: z.enum(UPDATE_CHANNELS).nullable(),
  /** Setup's "What do you mostly do?", kept on this device only; null until answered. */
  work: WorkSchema.nullable(),
  /** Setup's "Which IDE do you use?", kept on this device only; null until answered. */
  ide: IdeSchema.nullable(),
});

export type Settings = z.output<typeof SettingsSchema>;

export const DEFAULT_SETTINGS: Settings = {
  iconIn: "dockAndMenuBar",
  markDoneOnCopy: false,
  // Open decision 1: recall is on for a new install.
  recall: true,
  screenshotCards: false,
  chatLookups: false,
  shortcuts: {},
  updateChannel: null,
  work: null,
  ide: null,
};

/** The channel updates come from: the user's choice, or else the running build's own. */
export const effectiveUpdateChannel = (
  settings: Pick<Settings, "updateChannel">,
  version: string
): UpdateChannel => settings.updateChannel ?? channelOf(version);

const StoredSettingsSchema = z
  .string()
  .transform((text, ctx): z.core.util.JSONType => {
    try {
      return z.json().parse(JSON.parse(text));
    } catch {
      ctx.addIssue({ code: "custom", message: "not valid JSON" });

      return z.NEVER;
    }
  })
  .pipe(SettingsSchema.partial());

/** Settings from their file; missing, unknown or damaged values fall back to the defaults. */
export const readSettings = (raw: string | null): Settings => {
  const parsed = raw === null ? null : StoredSettingsSchema.safeParse(raw);

  return parsed?.success === true
    ? { ...DEFAULT_SETTINGS, ...parsed.data }
    : DEFAULT_SETTINGS;
};

/** The System Settings panes the privacy section opens. */
export const PRIVACY_PANES = [
  "accessibility",
  "screen",
  "automation",
  "files",
] as const;

export type PrivacyPane = (typeof PRIVACY_PANES)[number];

/** What the settings window shows: the stored settings, the system's login item and permissions, and the app's version. */
export interface SettingsView {
  readonly settings: Settings;
  /** False while an update check, download or restart is under way: the channel waits for it. */
  readonly channelCanChange: boolean;
  readonly openAtLogin: boolean;
  /** The tutorial's one-time hints show (kept with the tutorial, in tutorial.json). */
  readonly tips: boolean;
  readonly version: string;
  /** Whether macOS allows Accessibility and Screen Recording; Screen Recording as it was at launch. Both true elsewhere. */
  readonly permissions: Readonly<Record<PermissionId, boolean>>;
}
