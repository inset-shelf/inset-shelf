import type { ReleaseNotes } from "@shared/tutorial";

/**
 * Inset Shelf's What's new: one entry for every version, newest first. This
 * list feeds both the in-app card and the public changelog, and its Show Me
 * spotlights new controls (anchors marked with `data-coach`, on the shelf).
 * shelf-whats-new.test.ts fails while package.json's version has no entry.
 *
 * Write briefly in plain, everyday language for non-technical users. Include
 * everything that changed, summarizing technical, security, and dependency
 * updates in simple terms.
 */

export const WHATS_NEW_TITLE = "What’s new";

export const shelfReleaseNotes = (mac: boolean): readonly ReleaseNotes[] => [
  {
    changes: [
      {
        text: mac
          ? "Tap Shift twice anywhere to open a floating capture box. Write a note, add details or a due date, start a drawing or link a window, and press Return to save."
          : "Tap Shift twice anywhere to open a floating capture box. Write a note, add details or a due date, start a drawing or link a window, and press Enter to save.",
        title: "Quick Capture window",
      },
      {
        text: mac
          ? "Type # in Quick Capture to pick or create a section, end a note with #Section to file it there, or press ⌘S (or ⌘1–9) to switch sections."
          : "Type # in Quick Capture to pick or create a section, end a note with #Section to file it there, or press Ctrl+S (or Ctrl+1–9) to switch sections.",
        title: "Save straight to a section",
      },
      {
        text: mac
          ? "Drop or attach files (⇧⌘U), paste images, or take a screenshot (⇧⌘P) right from Quick Capture. Your note saves as the screenshot’s caption, and if you cancel, your draft comes back. You can also add a caption and section on the screenshot preview."
          : "Drop or attach files (Shift+Ctrl+U), paste images, or take a screenshot (Shift+Ctrl+P) right from Quick Capture. Your note saves as the screenshot’s caption, and if you cancel, your draft comes back. You can also add a caption and section on the screenshot preview.",
        title: "Screenshots and files",
      },
      {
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
        text: mac
          ? "Move finished notes out of your shelf into a searchable Archive. Open it from the shelf header, the app menu, or ⇧⌘A to restore, copy, or delete old notes."
          : "Move finished notes out of your shelf into a searchable Archive. Open it from the shelf header, the tray menu, or Shift+Ctrl+A to restore, copy, or delete old notes.",
        title: "Archive",
      },
      {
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
        text: "Double Shift with nothing selected now opens the shelf with the note field ready to type. Add to Shelf on a screenshot card focuses the shelf right away too.",
        title: "Faster note capture",
      },
      {
        text: "A grab strip above the header gives you more room to move the shelf window.",
        title: "Easier to drag",
      },
      {
        text: "Copy Source in an item’s menu copies its full window title, app, and address. Hover an item’s source line — or open Details — to see them in full.",
        title: "Full source & Copy Source",
      },
      {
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
