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
          ? "Tap Shift twice in another app to open Quick Capture with your selected text, or start from a blank note. Add a description, next steps or a due date, then press Return to save. Select files in Finder and tap Shift twice to save them directly."
          : "Tap Shift twice in another app to open Quick Capture with your selected text, or start from a blank note. Add a description, next steps or a due date, then press Enter to save. Select files in File Explorer and tap Shift twice to save them directly.",
        title: "Quick Capture window",
      },
      {
        kind: "feature",
        text: "Type # in the shelf’s note field or in Quick Capture to pick or create a section for just that note. Quick Capture also has a section button at the top. A # you leave as text stays in the note.",
        title: "Save straight to a section",
      },
      {
        kind: "improvement",
        text: mac
          ? "Click a section’s dot to choose where new items go. This replaces ⌘1–9 and the “# Name” command for switching sections."
          : "Click a section’s dot to choose where new items go. This replaces Ctrl+1–9 and the “# Name” command for switching sections.",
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
          ? "Drop files, attach them with ⇧⌘U, paste images, or take a screenshot with ⇧⌘P in Quick Capture. Save keeps your words and attachments together. You can also add a caption and choose a section on the screenshot card."
          : "Drop files, attach them with Ctrl+Shift+U, paste images, or take a screenshot with Ctrl+Shift+P in Quick Capture. Save keeps your words and attachments together. You can also add a caption and choose a section on the screenshot card.",
        title: "Screenshots and files in Quick Capture",
      },
      {
        kind: "feature",
        text: "Every shelf item can hold text and up to 12 attachments, including screenshots, drawings and files. Drop files or drag a screenshot card onto an open row or its Details. A drop on the shelf’s note field creates a separate item and keeps your draft. Copy includes the item’s text and attachments.",
        title: "Attachments on any item",
      },
      {
        kind: "improvement",
        text: mac
          ? "Click anywhere on a card to expand it, then click its text to edit it. Click an attachment to select it, or double-click to open it. In Details, click the selected file’s path under Source to show it in Finder, and edit pin labels under the attachments."
          : "Click anywhere on a card to expand it, then click its text to edit it. Click an attachment to select it, or double-click to open it. In Details, click the selected file’s path under Source to show it in File Explorer, and edit pin labels under the attachments.",
        title: "Open and edit items in place",
      },
      {
        kind: "feature",
        text: mac
          ? "Code captures keep their indentation and show the file and project when available. Click the source line on a VS Code capture to open its file, at the captured line when it can be found. Copy with Details includes the code as a code block and names its file."
          : "Code captures keep their indentation and show the file and project when the editor’s title identifies them. Copy with Details includes the code as a code block and names its file.",
        title: "Code captures keep their context",
      },
      {
        kind: "feature",
        text: "When you return to a window with open items, click the items-from-here notice or the From here chip in shelf search. A note you write while that filter is active is saved with that window as its source.",
        title: "Pick up where you left off",
      },
      {
        kind: "feature",
        text: "Open Custom Colour in an item’s ⋯ menu or in the drawing toolbar. Click the bookmark beside the hex code to save a colour. Up to three saved colours appear in both places, including after you quit.",
        title: "Save your own colours",
      },
      {
        kind: "feature",
        text: mac
          ? "Choose All Releases on this card, or Changelog in the Help menu or the menu bar icon’s menu. The window shows the release notes that ship with the app, newest first, grouped by kind."
          : "Choose All Releases on this card, or Changelog in the shelf’s ⋯ menu or the notification area icon’s menu. The window shows the release notes that ship with the app, newest first, grouped by kind.",
        title: "Changelog",
      },
      {
        kind: "improvement",
        text: "Open Archive from the shelf’s More menu to see cards grouped by the day you archived them. Search the list, click a card to read it, or use its Restore button to move it back to the shelf. Each card has its own Copy and Delete actions.",
        title: "A simpler Archive",
      },
      {
        kind: "fix",
        text: "When the clipboard is busy or unreadable, Double Shift opens Quick Capture and explains what happened. Capture leaves newer clipboard contents alone, and bringing Quick Capture forward keeps the draft you already started.",
        title: "More reliable capture and clipboard handling",
      },
      {
        kind: "fix",
        text: mac
          ? "Quick Capture tells you when screenshots need Screen Recording permission. Saving from the screenshot card while an item’s Details are open keeps them in view and offers Show to jump to the screenshot."
          : "Snipping Tool shows one screenshot card per snip, even with autosave off. A normal snip from Quick Capture waits beside your draft. Saving from the screenshot card while Details are open offers Show and leaves your place intact.",
        title: "More reliable screenshots",
      },
    ],
    spotlight: [
      {
        anchor: "composer",
        id: "one-note-section",
        text: "Type # here to choose or create a section for this note.",
        title: "Choose a section for this note",
      },
      {
        anchor: "add-button",
        id: "shelf-note-extras",
        text: "Use + to take a screenshot or add a description, next steps or a due date to your note.",
        title: "Add to your note",
      },
      {
        anchor: "shelf-list",
        id: "item-colour-picker",
        text: "Open an item’s ⋯ menu and choose Custom Colour. Click the bookmark beside the hex code to keep that colour in your palette.",
        title: "Save a custom colour",
      },
      {
        anchor: "item-source",
        id: "open-item-source",
        text: mac
          ? "This line names where the item came from. On a VS Code capture, click it to go back to the file."
          : "This line names where the item came from. Code captures can show the file and project here.",
        title: "Find an item’s source",
      },
      {
        anchor: "shelf-menu",
        id: "shelf-help-and-archive",
        text: mac
          ? "Open More for Archive, New Section, Settings or Help. Help opens the user guide in your browser."
          : "Open More for Archive, New Section, Settings, Changelog or Help. Help opens the user guide in your browser.",
        title: "Find the shelf’s tools",
      },
    ],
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
