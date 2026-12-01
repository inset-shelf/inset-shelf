import type { ReleaseNotes } from "@shared/tutorial";

/**
 * Inset Shelf's What's new: one entry for every version, newest first. This
 * list feeds both the in-app card and the public changelog, and its Show Me
 * spotlights new controls (anchors marked with `data-coach`, on the shelf).
 * shelf-whats-new.test.ts fails while package.json's version has no entry.
 *
 * Write for the person using the app: what they can do now, and where. Give
 * each change its kind: a `feature` (something new to try), an `improvement`
 * (something that works better), a `fix`, or a `security` change. Features and
 * improvements lead; fixes and security changes are listed quieter, under
 * them. Leave out fixes they would never notice. The Changelog window lists
 * every release this way.
 */

export const WHATS_NEW_TITLE = "What’s new";

export const shelfReleaseNotes = (mac: boolean): readonly ReleaseNotes[] => [
  {
    changes: [
      {
        kind: "feature",
        text: mac
          ? "Tap Shift twice anywhere to open a floating capture box. Write a note, add details or a due date, start a drawing or link a window, and press Return to save."
          : "Tap Shift twice anywhere to open a floating capture box. Write a note, add details or a due date, start a drawing or link a window, and press Enter to save.",
        title: "Quick Capture window",
      },
      {
        kind: "feature",
        text: "Type # in any note field to pick or create the section for that note, or click the section button in Quick Capture. The pick is for this note only, and a # you don’t pick stays in your text.",
        title: "Save straight to a section",
      },
      {
        kind: "improvement",
        text: mac
          ? "Fewer keys to remember: ⌘1–9 and the “# Name” command no longer switch sections. Click a section’s dot to choose where new items go, or type # to file one note elsewhere."
          : "Fewer keys to remember: Ctrl+1–9 and the “# Name” command no longer switch sections. Click a section’s dot to choose where new items go, or type # to file one note elsewhere.",
        title: "Simpler sections",
      },
      {
        kind: "improvement",
        text: "The note field at the foot of the shelf now works like Quick Capture: its + takes a screenshot and adds a description, next steps or a due date, and # picks the section for that note.",
        title: "One note field everywhere",
      },
      {
        kind: "feature",
        text: mac
          ? "Drop or attach files (⇧⌘U), paste images, or take a screenshot (⇧⌘P) right from Quick Capture. Screenshots and pasted images wait beside your note, so you can add words, details or more pictures before one Save; the first picture takes the note as its caption. You can also add a caption and section on the screenshot preview."
          : "Drop or attach files (Shift+Ctrl+U), paste images, or take a screenshot (Shift+Ctrl+P) right from Quick Capture. Screenshots and pasted images wait beside your note, so you can add words, details or more pictures before one Save; the first picture takes the note as its caption. You can also add a caption and section on the screenshot preview.",
        title: "Screenshots and files",
      },
      {
        kind: "improvement",
        text: mac
          ? "Screenshots now check for Screen Recording permission first and explain if something goes wrong. Your unfinished drafts stay safe when new text arrives, and your custom shortcuts are never overwritten."
          : "Screenshots taken from Quick Capture now show a preview and ask before saving, so copied images are never saved by mistake. Your unfinished drafts stay safe when new text arrives, and your custom shortcuts are never overwritten.",
        title: "Safer and more reliable",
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
          ? "The release notes that ship with the app, in one window: newest first, every version up to yours, sorted by kind. Choose All Releases on this card, or Changelog in the Help menu or the menu bar icon’s menu."
          : "The release notes that ship with the app, in one window: newest first, every version up to yours, sorted by kind. Choose All Releases on this card, or Changelog in the ⋯ menu or the notification area icon’s menu.",
        title: "Changelog",
      },
      {
        kind: "improvement",
        text: "New features and improvements come first on this card; fixes and security changes sit below them, under a single line you can open.",
        title: "Changes sorted by kind",
      },
    ],
    spotlight: [],
    version: "0.4.1",
  },
  {
    changes: [
      {
        kind: "improvement",
        text: "Inset Shelf now also looks for a new version every hour while it runs. When it finds one, it asks the next time you open the shelf, never while you work in another app. Nothing downloads until you choose Update.",
        title: "Hourly update checks",
      },
      {
        kind: "feature",
        text: mac
          ? "Archive finished notes instead of deleting them: they leave your shelf but stay searchable and restorable. Open it from the shelf header, app menu, or ⇧⌘A."
          : "Archive finished notes instead of deleting them: they leave your shelf but stay searchable and restorable. Open it from the shelf header, tray menu, or Shift+Ctrl+A.",
        title: "Archive",
      },
      {
        kind: "feature",
        text: "Want new features first? Choose Nightly under Updates in Settings to get a new build each day the app changed. Stable stays the default.",
        title: "Nightly builds",
      },
      {
        kind: "improvement",
        text: "Updated core components and locked their versions to keep the app fast, stable, and secure.",
        title: "Under-the-hood updates",
      },
    ],
    spotlight: [
      {
        anchor: "open-archive",
        id: "open-archive",
        text: "Open the Archive from here to search, restore, copy or delete the notes you archived.",
        title: "Archive",
      },
    ],
    version: "0.4.0",
  },
  {
    changes: [
      {
        kind: "improvement",
        text: "Double Shift with nothing selected now opens the shelf with the note field ready to type. Add to Shelf on a screenshot card focuses the shelf right away too.",
        title: "Faster note capture",
      },
      {
        kind: "improvement",
        text: "A grab strip above the header gives you more room to move the shelf window.",
        title: "Easier to drag",
      },
      {
        kind: "feature",
        text: "Copy Source in an item’s menu copies its full window title, app, and address. Hover an item’s source line — or open Details — to see them in full.",
        title: "Full source & Copy Source",
      },
      {
        kind: "fix",
        text: mac
          ? "Typing Space, Return, or Backspace in a caption no longer triggers item actions, and opening a long note for editing keeps your scroll position."
          : "Opening a long note for editing now keeps your scroll position instead of jumping to the end.",
        title: "Steadier note & caption editing",
      },
    ],
    spotlight: [
      {
        anchor: "composer",
        id: "quick-note-capture",
        text: "Double Shift with nothing selected opens the shelf with this note field focused, ready to type.",
        title: "Faster note capture",
      },
      {
        anchor: "item-source",
        id: "copy-source",
        text: "Hover an item’s source to see the full title, app, and address, or use Copy Source in its menu.",
        title: "Full source & Copy Source",
      },
    ],
    version: "0.3.1",
  },
  {
    changes: [
      {
        kind: "feature",
        text: mac
          ? "Open Keyboard Shortcuts (⌘/, Help › Keyboard Shortcuts, or the ⋯ menu), click any boxed key and press the new one — or double-tap ⇧, ⌃, ⌥ or ⌘ for global shortcuts. Press ⌫ to remove a shortcut, or Reset to restore defaults."
          : "Open Keyboard Shortcuts (Ctrl+/, or in the ⋯ menu), click any boxed key and press the new one — or double-tap Shift, Ctrl or Alt for global shortcuts. Press Backspace to remove a shortcut, or Reset to restore defaults.",
        title: "Custom keyboard shortcuts",
      },
    ],
    spotlight: [
      {
        anchor: "shelf-menu",
        id: "custom-shortcuts",
        text: mac
          ? "Open Keyboard Shortcuts here (or press ⌘/) to change or reset any shortcut."
          : "Open Keyboard Shortcuts here (or press Ctrl+/) to change or reset any shortcut.",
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
          ? "After each update, this card lists what changed. Help › What’s New, or the menu bar icon’s menu, brings it back."
          : "After each update, this card lists what changed. What’s New in the ⋯ menu, or the notification area icon’s menu, brings it back.",
        title: "What’s new, after every update",
      },
      {
        kind: "feature",
        text: mac
          ? "Inset Shelf looks for a new version when it starts and asks before it downloads or installs anything: Update, or continue with the version you have. Check for Updates… in the Inset Shelf menu or the menu bar icon’s menu checks any time."
          : "Inset Shelf looks for a new version when it starts and asks before it downloads or installs anything: Update, or continue with the version you have. Check for Updates… in the notification area icon’s menu checks any time.",
        title: "Updates, your choice",
      },
      {
        kind: "security",
        text: "Looking up chat titles (ChatGPT, T3 Code) and screenshot cards are now off until you turn them on in Settings. Privacy & permissions shows what the app can reach, and why.",
        title: "Privacy & permissions in Settings",
      },
      {
        kind: "security",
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
