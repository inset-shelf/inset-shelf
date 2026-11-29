import type { ReleaseNotes } from "@shared/tutorial";

/**
 * Inset Shelf's What's new: one entry for every release, newest first. The
 * card on the shelf lists the changes once after an update, and its Show Me
 * spotlights the new controls (anchors marked with `data-coach`, on the
 * shelf). shelf-whats-new.test.ts fails while package.json's version has no
 * entry, so a release can't ship without one.
 *
 * Write for the person using the app: what they can do now, and where. Leave
 * out fixes they would never notice.
 */

export const WHATS_NEW_TITLE = "What’s new";

export const shelfReleaseNotes = (mac: boolean): readonly ReleaseNotes[] => [
  {
    changes: [
      {
        text: mac
          ? "After each update, this card lists what changed. Help › What’s New, or the menu bar icon’s menu, brings it back."
          : "After each update, this card lists what changed. What’s New in the ⋯ menu, or the notification area icon’s menu, brings it back.",
        title: "What’s new, after every update",
      },
      {
        text: mac
          ? "Inset Shelf looks for a new version when it starts and asks before it downloads or installs anything: Update, or continue with the version you have. Check for Updates… in the Inset Shelf menu or the menu bar icon’s menu checks any time."
          : "Inset Shelf looks for a new version when it starts and asks before it downloads or installs anything: Update, or continue with the version you have. Check for Updates… in the notification area icon’s menu checks any time.",
        title: "Updates, your choice",
      },
      {
        text: "Looking up chat titles (ChatGPT, T3 Code) and screenshot cards are now off until you turn them on in Settings. Privacy & permissions shows what the app can reach, and why.",
        title: "Privacy & permissions in Settings",
      },
      {
        text: "Double Shift skips text a password manager marks as private, and never leaves your clipboard changed.",
        title: "Safer Double Shift",
      },
    ],
    spotlight: [
      {
        anchor: "whats-new",
        id: "whats-new",
        text: mac
          ? "What changed in each update shows here once. Help › What’s New brings it back any time."
          : "What changed in each update shows here once. What’s New in the ⋯ menu brings it back any time.",
        title: "What’s new",
      },
      {
        anchor: "shelf-menu",
        id: "privacy-settings",
        text: "Settings is here. Turn on chat lookups under Privacy & permissions, and screenshot cards under Screenshots.",
        title: "Privacy & permissions",
      },
    ],
    version: "0.2.0",
  },
];
