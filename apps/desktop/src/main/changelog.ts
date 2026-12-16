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
 * - A title of two to four words that names the change, and makes sense
 *   without its text: What's new lists titles alone, and opens a change's
 *   text only when it is clicked.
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
          ? "First-run setup asks what you do and which IDE you use, then picks capture and shelf keys that don’t clash with it, such as Double Option for JetBrains IDEs."
          : "First-run setup asks what you do and which IDE you use, then picks capture and shelf keys that don’t clash with it, such as Double Alt and Shift+Alt+Q for JetBrains IDEs.",
        title: "Shortcuts for your IDE",
      },
      {
        kind: "improvement",
        text: "Setup’s Shortcuts page also sets the keys that show or hide the shelf, and its practice field tries both.",
        title: "Shelf shortcut in setup",
      },
      {
        kind: "improvement",
        text: "Setup’s Extras page offers Show new screenshots and Look up chat titles and links, both off until you turn them on.",
        title: "Extras in setup",
      },
      {
        kind: "improvement",
        text: "Closing setup before it’s done brings it back on the same page the next time you open Inset Shelf.",
        title: "Unfinished setup resumes",
      },
      {
        kind: "improvement",
        text: "The Getting started checklist adds the command palette, and its screenshot task offers Turn on while Show new screenshots is off.",
        title: "More in Getting started",
      },
      {
        kind: "security",
        text: "When an update finishes downloading, the app sends inset-shelf.com the old and new version, the channel and your system, and nothing that identifies you.",
        title: "Anonymous update count",
      },
    ],
    spotlight: [],
    version: "0.7.2",
  },
  {
    changes: [
      {
        kind: "feature",
        text: "Quick Capture takes both selected text and new screenshots, with files, drawings and linked windows waiting in the note field. The buttons along its foot add a due date, next steps, a description, files, a drawing or a screenshot, and nothing is saved until you choose Save.",
        title: "Redesigned Quick Capture",
      },
      {
        kind: "feature",
        text: "Give Write a note on the last capture a key in Keyboard Shortcuts: Double Shift then saves your selection at once, and that key opens Quick Capture to add a note to it.",
        title: "Save now, write later",
      },
      {
        kind: "feature",
        text: "Opening a saved selection’s source highlights the passage in your browser, or opens a code capture’s file at that passage.",
        title: "Jump back to the passage",
      },
      {
        kind: "feature",
        text: "Pan and zoom the drawing window with the trackpad, the mouse wheel or the zoom control in its corner, and resize pen strokes and text with Select.",
        title: "Endless drawing canvas",
      },
      {
        kind: "feature",
        text: "Choose Thin, Bold or Extra Bold strokes and text from S to XL in the drawing toolbar.",
        title: "Stroke and text sizes",
      },
      {
        kind: "feature",
        text: "Press E in the drawing window to erase, and press it again to switch between erasing ink and whole marks. The stroke width picker sets its size.",
        title: "Drawing eraser",
      },
      {
        kind: "improvement",
        text: "After an update, a What’s new badge beside the shelf’s ⋯ button lists the changes. Show Me Around is gone, and the Changelog still lists every release.",
        title: "What’s new badge",
      },
      {
        kind: "improvement",
        text: "Send Feedback… in the shelf’s ⋯ menu opens the feedback page in your browser. Inset no longer keeps notes for the team, so #feedback is an ordinary section again.",
        title: "Simpler feedback",
      },
      {
        kind: "improvement",
        text: "Updated Electron and other core components.",
        title: "Under-the-hood updates",
      },
      {
        kind: "fix",
        text: mac
          ? "The shelf and Quick Capture open at once on the desktop you’re on, even when the app in front is slow to answer, and fill in the source as soon as it is read."
          : "The shelf and Quick Capture open at once, even when the app in front is slow to answer, and fill in the source as soon as it is read.",
        title: "Opens without waiting",
      },
      {
        kind: "fix",
        text: "Quick Capture confirms every save, even with the shelf open. A saved selection shows its source once and keeps your note as its description.",
        title: "Clearer Quick Capture saves",
      },
      {
        kind: "fix",
        text: "An item captured from a Claude Code session in the Claude app reopens that session there.",
        title: "Claude Code sessions reopen",
      },
      {
        kind: "fix",
        text: "On an empty shelf, the guide fits under the Getting started card.",
        title: "Tidier empty shelf",
      },
    ],
    spotlight: [
      {
        anchor: "shelf-menu",
        id: "send-feedback-menu",
        text: "Choose Send Feedback… here to tell the Inset team what you think.",
        title: "Send feedback",
      },
    ],
    version: "0.7.1",
  },
  {
    changes: [
      {
        kind: "feature",
        text: mac
          ? "Press ⌘K, or choose Command Palette in the shelf’s ⋯ menu, to find any item or action and run it from the keyboard."
          : "Press Ctrl+K, or choose Command Palette in the shelf’s ⋯ menu, to find any item or action and run it from the keyboard.",
        title: "Command palette",
      },
      {
        kind: "feature",
        text: "Checked items fold under a Done row at the end of their section; click it to show them. Checking items off offers Undo.",
        title: "Done items fold away",
      },
      {
        kind: "feature",
        text: "Once you drag the shelf, it opens there at the same size, whichever window is in front. Choose Snap Back Beside Window in the shelf’s ⋯ menu to dock it again.",
        title: "Shelf stays where you put it",
      },
      {
        kind: "feature",
        text: "Checklist lines such as “- [ ] Pack” in a new note, in Quick Capture or the shelf’s note field, are saved as Next Steps. Turn on Keep bullets in the note to keep plain bullets as text.",
        title: "Checklists become Next Steps",
      },
      {
        kind: "feature",
        text: "Quick Capture shows the window you came from even with nothing selected, and saves your note with it. Click ✕ on it to save without.",
        title: "Quick Capture keeps the source",
      },
      {
        kind: "feature",
        text: mac
          ? "Choose Link Window… in Quick Capture’s + menu, or press ⇧⌘L, to link the window in front or others to your note while Quick Capture stays open."
          : "Choose Link Window… in Quick Capture’s + menu, or press Ctrl+Shift+L, to link the window in front or others to your note. Reopen brings a linked window to the front, or opens its page or shows its file in File Explorer, and New Window Link… is in the shelf’s ⋯ menu.",
        title: "Link windows from Quick Capture",
      },
      {
        kind: "feature",
        text: "Type #feedback in the note field or Quick Capture and choose Add as Feedback to keep a note for the Inset team. Send Feedback… opens a form with your notes, and nothing is sent before that. A change you asked for shows “You asked for this”.",
        title: "Send feedback",
      },
      {
        kind: "improvement",
        text: mac
          ? "Double-click an item or press Return to open its Details, where you edit its words."
          : "Double-click an item or press Enter to open its Details, where you edit its words.",
        title: "Open Details directly",
      },
      {
        kind: "improvement",
        text: mac
          ? "Minimize the shelf with ⌘M like any other window. It no longer floats above other windows unless you turn on Float on Top in its ⋯ menu or the Window menu."
          : "The shelf has its own taskbar button and can be minimized like any other window. It no longer floats above other windows unless you turn on Float on Top in its ⋯ menu.",
        title: "A normal window",
      },
      {
        kind: "improvement",
        text: "An item’s menu groups Copy, Copy with Details, Copy with Link and Copy Source under one Copy entry. Their shortcuts work as before.",
        title: "One Copy entry",
      },
      {
        kind: "improvement",
        text: "Menus show your keys beside more entries, such as Check Off, Edit and the sections next to the current one in Move to.",
        title: "More shortcuts in menus",
      },
      {
        kind: "improvement",
        text: "First-run setup lets you choose your capture keys, try them in a practice field, and turn on Open at Login. Open at Login in Settings shows whether the app will really open when you sign in.",
        title: "More choices in setup",
      },
      {
        kind: "improvement",
        text: "What’s new lists every release since your last update as one list of titles. Click a title to read about that change.",
        title: "Shorter What’s new",
      },
    ],
    spotlight: [
      {
        anchor: "shelf-menu",
        id: "command-palette",
        text: "Open Command Palette here to find any item or action and run it.",
        title: "Command palette",
      },
      {
        anchor: "shelf-list",
        id: "done-row",
        text: "Checked items fold under a Done row at the end of each section. Click it to show them.",
        title: "Done items fold away",
      },
    ],
    version: "0.6.0",
  },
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
        text: "The shelf shows what changed after each update.",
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
        anchor: "shelf-menu",
        id: "privacy-settings",
        text: "Turn on chat lookups and screenshot cards in Settings, here.",
        title: "Privacy settings",
      },
    ],
    version: "0.2.0",
  },
];
