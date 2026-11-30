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
          ? "Double Shift with nothing selected, or with text selected, opens a floating Quick Capture window. Type a note, add a Description, Next Steps or Due date, then press Return to save it to the shelf."
          : "Double Shift with nothing selected, or with text selected, opens a floating Quick Capture window. Type a note, add a Description, Next Steps or Due date, then press Enter to save it to the shelf.",
        title: "Quick Capture window",
      },
      {
        text: mac
          ? "Writing a new note, end it with #Section to file it there. With selected text in Quick Capture, use ⌘S (or ⌘1–9 for the first nine) to pick a section, or create one, instead. A #tag there stays in the note."
          : "Writing a new note, end it with #Section to file it there. With selected text in Quick Capture, use Ctrl+S (or Ctrl+1–9 for the first nine) to pick a section, or create one, instead. A #tag there stays in the note.",
        title: "File straight into a section",
      },
      {
        text: "Attach files or take a screenshot from Quick Capture. A screenshot saves with your note and details as its caption. If you cancel it or it fails, Quick Capture reopens with your draft. The screenshot preview card takes a caption and a section too.",
        title: "Screenshots and files, with a caption",
      },
      {
        text: mac
          ? "Archive keeps notes you are done with out of the shelf but searchable. Open it from the shelf header, the app menu, or ⇧⌘A, then restore, copy or delete what is there."
          : "Archive keeps notes you are done with out of the shelf but searchable. Open it from the shelf header, the notification area icon’s menu, or Shift+Ctrl+A, then restore, copy or delete what is there.",
        title: "Archive window",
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
