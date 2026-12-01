import type { ReleaseNotes } from "@shared/tutorial";

/**
 * Inset Shelf's changelog: one entry for every release, newest first. The
 * Changelog window lists every release up to the installed one; the What's
 * new card on the shelf shows the ones since the last update, and its Show Me
 * spotlights the new controls (anchors marked with `data-coach`, on the
 * shelf). A stable release's GitHub notes start with the same entries.
 * changelog.test.ts fails while package.json's version has no entry, so a
 * release can't ship without one.
 *
 * Write for someone glancing at a card between tasks:
 * - A title of two to four words that names the change.
 * - One short sentence: what they can do now, and where. Name the control,
 *   not the implementation. No "now", no marketing words.
 * - Give each change its kind: a `feature` (something new to try), an
 *   `improvement` (something that works better), a `fix`, or a `security`
 *   change. Features and improvements lead; fixes and security changes are
 *   folded below them. Leave out what nobody would notice.
 */
export const changelog = (mac: boolean): readonly ReleaseNotes[] => [
  {
    changes: [
      {
        kind: "feature",
        text: mac
          ? "Tap Shift twice anywhere to jot a note, with details, a due date or a drawing. Press Return to save."
          : "Tap Shift twice anywhere to jot a note, with details, a due date or a drawing. Press Enter to save.",
        title: "Quick Capture",
      },
      {
        kind: "feature",
        text: "Type # in Quick Capture to pick a section, or end a note with #Section.",
        title: "Save to a section",
      },
      {
        kind: "feature",
        text: mac
          ? "Attach files (⇧⌘U) or take a screenshot (⇧⌘P) from Quick Capture; your note becomes its caption."
          : "Attach files (Shift+Ctrl+U) or take a screenshot (Shift+Ctrl+P) from Quick Capture; your note becomes its caption.",
        title: "Screenshots and files",
      },
      {
        kind: "feature",
        text: mac
          ? "Every release’s notes in one window. Open it with All Releases here, or Help › Changelog."
          : "Every release’s notes in one window. Open it with All Releases here, or Changelog in the ⋯ menu.",
        title: "Changelog",
      },
      {
        kind: "improvement",
        text: "New features come first here, fixes fold away, and skipped updates share one list.",
        title: "Clearer update notes",
      },
      {
        kind: "improvement",
        text: mac
          ? "Unfinished drafts and custom shortcuts stay safe, and screenshots check for permission first."
          : "Unfinished drafts and custom shortcuts stay safe, and screenshots ask before saving.",
        title: "Safer drafts",
      },
    ],
    spotlight: [],
    version: "0.5.0",
  },
  {
    changes: [
      {
        kind: "feature",
        text: mac
          ? "Archive notes you’re done with: they leave the shelf but stay searchable. Open it from the ⋯ menu or with ⇧⌘A."
          : "Archive notes you’re done with: they leave the shelf but stay searchable. Open it from the ⋯ menu or with Shift+Ctrl+A.",
        title: "Archive",
      },
      {
        kind: "feature",
        text: "Get new features first: choose Nightly under Updates in Settings.",
        title: "Nightly builds",
      },
      {
        kind: "improvement",
        text: "Inset Shelf checks for updates every hour and asks when you next open the shelf.",
        title: "Hourly update checks",
      },
      {
        kind: "improvement",
        text: "Updated core components for speed, stability and security.",
        title: "Under-the-hood updates",
      },
    ],
    spotlight: [
      {
        anchor: "shelf-menu",
        id: "open-archive",
        text: "The Archive is in this menu: search, restore or delete archived notes.",
        title: "Archive",
      },
    ],
    version: "0.4.0",
  },
  {
    changes: [
      {
        kind: "feature",
        text: "Hover an item’s source to see it in full, or choose Copy Source in its menu.",
        title: "Copy Source",
      },
      {
        kind: "improvement",
        text: "Double Shift with nothing selected opens the shelf ready for a note.",
        title: "Faster notes",
      },
      {
        kind: "improvement",
        text: "Drag the shelf by the strip above its header.",
        title: "Easier to move",
      },
      {
        kind: "fix",
        text: mac
          ? "Typing in a caption no longer triggers item actions, and long notes keep their scroll position."
          : "Long notes keep their scroll position when you edit them.",
        title: "Steadier editing",
      },
    ],
    spotlight: [
      {
        anchor: "composer",
        id: "quick-note-capture",
        text: "Double Shift with nothing selected opens the shelf here, ready to type.",
        title: "Faster notes",
      },
      {
        anchor: "item-source",
        id: "copy-source",
        text: "Hover a source to see it in full, or use Copy Source in the item’s menu.",
        title: "Copy Source",
      },
    ],
    version: "0.3.1",
  },
  {
    changes: [
      {
        kind: "feature",
        text: mac
          ? "Change any shortcut in Keyboard Shortcuts (⌘/): click a key and press a new one."
          : "Change any shortcut in Keyboard Shortcuts (Ctrl+/): click a key and press a new one.",
        title: "Custom shortcuts",
      },
    ],
    spotlight: [
      {
        anchor: "shelf-menu",
        id: "custom-shortcuts",
        text: mac
          ? "Open Keyboard Shortcuts here, or press ⌘/."
          : "Open Keyboard Shortcuts here, or press Ctrl+/.",
        title: "Keyboard Shortcuts",
      },
    ],
    version: "0.3.0",
  },
  {
    changes: [
      {
        kind: "feature",
        text: mac
          ? "This card shows what changed after each update. Help › What’s New brings it back."
          : "This card shows what changed after each update. What’s New in the ⋯ menu brings it back.",
        title: "What’s new",
      },
      {
        kind: "feature",
        text: "Inset Shelf asks before it downloads or installs an update.",
        title: "Updates, your choice",
      },
      {
        kind: "security",
        text: "Chat title lookups and screenshot cards stay off until you turn them on in Settings.",
        title: "Privacy settings",
      },
      {
        kind: "security",
        text: "Double Shift skips text a password manager marks as private.",
        title: "Safer Double Shift",
      },
    ],
    spotlight: [
      {
        anchor: "whats-new",
        id: "whats-new",
        text: mac
          ? "What changed shows here once after each update. Help › What’s New brings it back."
          : "What changed shows here once after each update. What’s New in the ⋯ menu brings it back.",
        title: "What’s new",
      },
      {
        anchor: "shelf-menu",
        id: "privacy-settings",
        text: "Turn on chat lookups and screenshot cards in Settings, here.",
        title: "Privacy settings",
      },
    ],
    version: "0.2.0",
  },
];
