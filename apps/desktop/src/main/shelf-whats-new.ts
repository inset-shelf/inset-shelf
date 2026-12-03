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
        text: mac
          ? "Type # in Quick Capture to pick or create a section, end a note with #Section to file it there, or press ⌘S (or ⌘1–9) to switch sections."
          : "Type # in Quick Capture to pick or create a section, end a note with #Section to file it there, or press Ctrl+S (or Ctrl+1–9) to switch sections.",
        title: "Save straight to a section",
      },
      {
        kind: "feature",
        text: mac
          ? "Drop or attach files (⇧⌘U), paste images, or take a screenshot (⇧⌘P) right from Quick Capture. Your note saves as the screenshot’s caption, and if you cancel, your draft comes back. You can also add a caption and section on the screenshot preview."
          : "Drop or attach files (Shift+Ctrl+U), paste images, or take a screenshot (Shift+Ctrl+P) right from Quick Capture. Your note saves as the screenshot’s caption, and if you cancel, your draft comes back. You can also add a caption and section on the screenshot preview.",
        title: "Screenshots and files",
      },
      {
        kind: "improvement",
        text: mac
          ? "Screenshots now check for Screen Recording permission first and explain if something goes wrong. Your unfinished drafts stay safe when new text arrives, and your custom shortcuts are never overwritten."
          : "Screenshots taken from Quick Capture now show a preview and ask before saving, so copied images are never saved by mistake. Your unfinished drafts stay safe when new text arrives, and your custom shortcuts are never overwritten.",
        title: "Safer and more reliable",
      },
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
      {
        kind: "feature",
        text: "Every entry is its words plus whatever is attached to it. A row shows a picture as a small thumbnail at its end, details read the same for every kind, and a click on a picture opens it.",
        title: "One row for every entry",
      },
      {
        kind: "feature",
        text: "Select code in an editor and its item names the file and project it came from. Click the item to open that file in the same editor, at the line its words are on now.",
        title: "Code that remembers its file",
      },
      {
        kind: "improvement",
        text: "Copied code pastes as a code block, and Copy with Details names its file in the project. Plain Copy carries an entry’s attachments, and a captured selection pastes just as you copied it.",
        title: "Copy keeps what you captured",
      },
      {
        kind: "feature",
        text: mac
          ? "Drag a screenshot’s card onto an item to attach it. A screenshot added while details are open keeps them, and its notice offers Show."
          : "Drag a screenshot’s card onto an item to attach it. A screenshot added while details are open keeps them, and its notice offers Show. A Windows snip shows one card on screen, and the shelf opens on screen beside a minimized window.",
        title: "Screenshots land where you point",
      },
      {
        kind: "improvement",
        text: "Every field in details edits in place and shows a quiet cue when you point at it. A row’s second line names only where its entry came from, and a click anywhere on a closed row’s card opens it.",
        title: "Editing in place",
      },
      {
        kind: "improvement",
        text: "Each attached file’s tile names the folder it came from. One click selects an attachment and two open it, and pins are named in details.",
        title: "Attachments you can read at a glance",
      },
      {
        kind: "improvement",
        text: "While the capture notice shows, tap Shift twice again to open Quick Capture. The ⋯ menu now holds New Section, Settings and Help, which opens the docs.",
        title: "Faster ways in",
      },
      {
        kind: "improvement",
        text: "Fields, cards, pills and menus share one look, with contrast that passes. Archived and the Archive’s Deleted read on one line with Undo.",
        title: "A calmer, more readable shelf",
      },
      {
        kind: "fix",
        text: "A capture puts your clipboard back only when it is still the capture’s own, and says so when it can’t. Double Shift saves files selected in Explorer on Windows.",
        title: "Safer clipboard and files",
      },
      {
        kind: "fix",
        text: "Quitting keeps a dragged screenshot’s copy until it is saved. The from-here chip follows the window in front, a window’s items on Windows are found by its title, and a space typed in a field stays a space on macOS.",
        title: "Screenshots, windows and fields",
      },
      {
        kind: "fix",
        text: "Leaving a field with Return or Esc keeps the keyboard in place, ↓ in the search selects a result, and Esc closes Settings.",
        title: "Keyboard fixes",
      },
      {
        kind: "security",
        text: "Updated tar, ws and minimatch to clear open security advisories.",
        title: "Dependency security updates",
      },
    ],
    spotlight: [],
    version: "0.5.0",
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
          ? "Archive finished notes instead of deleting them: they leave your shelf but stay searchable and restorable. Open it from the shelf’s More menu, the app menu, or ⇧⌘A."
          : "Archive finished notes instead of deleting them: they leave your shelf but stay searchable and restorable. Open it from the shelf’s More menu, the tray menu, or Shift+Ctrl+A.",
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
        anchor: "shelf-menu",
        id: "open-archive",
        text: "The Archive is in this menu. Open it to search, restore, copy or delete the notes you archived.",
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
