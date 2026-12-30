import { randomUUID } from "node:crypto";
import { access, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import {
  captureText,
  detailOps,
  hasDetails,
  mergeDescription,
  noteSteps,
} from "@shared/capture-details";
import type { CaptureDetails } from "@shared/capture-details";
import type { CodePlace } from "@shared/code-place";
import {
  archiveContract,
  CAPTURE_KEYS_STEP,
  captureContract,
  changelogContract,
  drawingContract,
  onboardingContract,
  pickerContract,
  screenshotContract,
  settingsContract,
  shelfContract,
  toastContract,
} from "@shared/contracts";
import type {
  ActionResult,
  AttachResult,
  CopyResult,
  AddMenuShortcuts,
  ComposerAttachResult,
  ComposerAttachment,
  ComposerFile,
  NoteResult,
  NoteSection,
  CaptureCommand,
  CaptureDraft,
  CaptureSubmitResult,
  CaptureView,
  CaptureWindowChoice,
  ArchiveView,
  ChangelogView,
  NoticeTone,
  Permission,
  PickerView,
  SectionSummary,
  ShelfCommand,
  ShotSaveTo,
} from "@shared/contracts";
import { openedMarks, sceneFileText } from "@shared/drawing-scene";
import type { StrokeMark } from "@shared/drawing-scene";
import { attachmentIn, ENTRY_KIND } from "@shared/entry";
import { newFeedbackCode } from "@shared/feedback";
import type { Rect } from "@shared/geometry";
import { insetUrl } from "@shared/inset-url";
import {
  bindingText,
  changeShortcut,
  GLOBAL_SHORTCUT_IDS,
  resetShortcut,
  resolveShortcuts,
  SHORTCUTS,
  loneTapOf,
  tapOf,
} from "@shared/keybindings";
import type {
  ShortcutChange,
  ShortcutId,
  ShortcutMap,
  ShortcutsView,
} from "@shared/keybindings";
import { isLocalAbsolutePath } from "@shared/local-path";
import type { OnboardingView } from "@shared/onboarding";
import { RECEIPT_MS, receiptHint } from "@shared/second-press";
import { effectiveUpdateChannel } from "@shared/settings";
import type {
  IconPlace,
  Settings,
  SettingsView,
  UpdateChannel,
} from "@shared/settings";
import {
  ATTACHMENTS_MAX,
  AttachmentIdSchema,
  archivedItems,
  clampPins,
  isArchived,
  ItemIdSchema,
  resolveSectionId,
  SectionIdSchema,
  sectionNamed,
  STEPS_MAX,
  TEXT_MAX,
  itemText,
  WINDOWS_MAX,
} from "@shared/shelf";
import type {
  AttachedFile,
  AttachedImage,
  Attachment,
  AttachmentId,
  ItemContext,
  ItemId,
  Picture,
  Pin,
  SectionId,
  ShelfImage,
  WindowRef,
} from "@shared/shelf";
import { showReleases } from "@shared/tutorial";
import {
  allowDevAppLinks,
  chatGptTitleToFind,
  desktopLink,
  isAppLink,
  openingApp,
} from "@shared/web-source";
import { windowName } from "@shared/window-title";
import {
  app,
  BrowserWindow,
  clipboard,
  ClipboardItem,
  desktopCapturer,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  powerMonitor,
  screen,
  shell,
  systemPreferences,
  webContents,
} from "electron";
import type {
  MenuItemConstructorOptions,
  NativeImage,
  OpenDialogOptions,
  WebContents,
} from "electron";

import { addedNotice, noticeText } from "./added-file";
import type { AddedNotice } from "./added-file";
import { appMenuTemplate, HELP_URL, PRIVACY_URL } from "./app-menu";
import { createArchiveWindow } from "./archive-window";
import { attachResult, createAttachments, PASTED_NAME } from "./attachments";
import type { AttachOutcome, DecodedImage } from "./attachments";
import {
  createAutomaticUpdateCheck,
  createHeldUpdateOffer,
  UPDATE_CHECK_INTERVAL_MS,
  updatePromptText,
} from "./automatic-update-check";
import { askInFront, boxDesk } from "./box-owner";
import { createCaptureDrags } from "./capture-drags";
import {
  joinedStash,
  joinPlace,
  nextStash,
  picturesIn,
  putAsideFor,
  stashedDraft,
} from "./capture-stash";
import type { CaptureStash, JoinPlace, PageDraft } from "./capture-stash";
import { refreshedCaptureView } from "./capture-view";
import { createCaptureWindow } from "./capture-window";
import { changelog } from "./changelog";
import { createChangelogWindow } from "./changelog-window";
import { gatedLookups } from "./chat-lookups";
import { ClipboardChangedError } from "./clipboard-changed";
import {
  clipboardContent,
  datalessClipboard,
  holdsAgainIn,
  readableClipboard,
  sameClipboard,
} from "./clipboard-match";
import { readUnconcealed } from "./clipboard-privacy";
import { createSequenceReader, sequenceCommand } from "./clipboard-sequence";
import { lineInFile } from "./code-line";
import { chatGptThreadLink } from "./codex-threads";
import { contained } from "./contained";
import { createContextRecall } from "./context-recall";
import { COPIED_FILE_TYPES, copiedFilePaths } from "./copied-files";
import { createCopyCommands } from "./copy-commands";
import { createCopyGate } from "./copy-gate";
import type { ClipboardContents } from "./copy-gate";
import { copySource } from "./copy-source";
import { createDrawingSaves, sameTarget } from "./drawing-save";
import type { DrawingTarget } from "./drawing-save";
import { createDrawingWindow } from "./drawing-window";
import { e2eEnv, e2eLog } from "./e2e-log";
import { attachedFileName } from "./export-name";
import {
  createClipboardStaging,
  createDragStaging,
  createOpenedStaging,
  createShotStaging,
  exportImage,
} from "./exports";
import { feedbackUrl, fitsFeedbackUrl } from "./feedback-link";
import { openFeedbackStore } from "./feedback-store";
import type { FrontRead } from "./front-watch";
import {
  EDITORS,
  frontKind,
  frontWindow,
  frontWindowId,
  OWN_FRONT,
} from "./front-window";
import type { FrontWindow } from "./front-window";
import { createGlobalShortcuts } from "./global-shortcuts";
import { serveContract } from "./ipc-kit";
import { createKeyMonitor } from "./key-monitor";
import {
  createLoginItem,
  LOGIN_ITEM_QUESTION,
  offerLoginItemRepairOnce,
} from "./login-item";
import { isDrawingKey } from "./menu-keys";
import {
  answerMenuKeys,
  createMenuOpenTracker,
  holdMenuBarKeys,
} from "./menu-open";
import { onNetworkMount } from "./network-mounts";
import { createOnboardingWindow } from "./onboarding-window";
import { openApp, openAppAt } from "./open-app";
import { fileIsThere, openCode, wordsToFind } from "./open-code";
import { openThreadByTitle } from "./open-thread";
import { createPageSettle, followPage } from "./page-settle";
import {
  createPendingShots,
  shotBase,
  shotEdit,
  shotPixelsPerDip,
} from "./pending-shots";
import type { PendingShot } from "./pending-shots";
import { appBundlePath, createAppTile } from "./permissions/bundle";
import { createOnboarding } from "./permissions/onboarding";
import { createPoller } from "./permissions/poller";
import { createOnboardingStore } from "./permissions/store";
import {
  createPermissionChecks,
  PRIVACY_PANE_URLS,
} from "./permissions/system";
import { createPickerWindow } from "./picker-window";
import { drawPinMarks } from "./pin-mark";
import { handleInsetProtocol, registerInsetScheme } from "./protocol";
import { quietDisk } from "./quiet-disk";
import {
  createQuitHold,
  drawingMarks,
  NATIVE_ANSWERS,
  nativeDialog,
  withinWait,
} from "./quit-hold";
import { errorMessage, reportSaveError } from "./save-error";
import { savedNotice } from "./saved-notice";
import { createShotSaves } from "./screenshot-saves";
import type { Shot, ShotCaption } from "./screenshot-saves";
import { createScreenshotWatcher } from "./screenshot-watcher";
import { createScreenshotWindow } from "./screenshot-window";
import { captureSelection } from "./selection";
import type { CopiedSelection, SelectionResult } from "./selection";
import {
  bannerAfter,
  captureLine,
  selectionBanner,
  selectionProblem,
  selectionUnread,
  warningToUser,
} from "./selection-problem";
import { openSettingsStore } from "./settings-store";
import { updateSettings } from "./settings-update";
import { createSettingsWindow } from "./settings-window";
import { settleWithin } from "./settle-within";
import { createShelfController } from "./shelf-controller";
import { createShelfHere } from "./shelf-here";
import {
  createShelfSetup,
  firstRun,
  osMajor,
  SHELF_PERMISSIONS,
  SHELF_STEPS,
  SHELF_HANDOFF,
  SHELF_TAGLINE,
  shelfOnboardingHandlers,
} from "./shelf-onboarding";
import { openShelfPlaceStore } from "./shelf-place-store";
import { failNextWrite, nodeStoreFs, openShelfStore } from "./shelf-store";
import type { WriteResult } from "./shelf-store";
import {
  CHECKLIST_TITLE,
  checklistDoneText,
  HOME_PAGE,
  SHELF_TASK_IDS,
  rewordShelfExamples,
  shelfExamples,
  shelfHints,
  shelfTasks,
  shelfTutorialExamples,
} from "./shelf-tutorial";
import { createShelfWindow } from "./shelf-window";
import { createShotDrop } from "./shot-drop";
import { shotFromFront } from "./shot-taken";
import { foundAt, showFile } from "./show-file";
import { t3ThreadTitle } from "./t3-threads";
import { keepUndoubted, screenshotTaker } from "./take-screenshot";
import { pageToOpen } from "./text-fragment";
import { createToastWindow } from "./toast-window";
import { createTray } from "./tray";
import type { ShelfTray } from "./tray";
import { followFocus, iconClick } from "./tray-menu";
import type { ShelfLeft, TrayAction } from "./tray-menu";
import { createTutorialStore } from "./tutorial/store";
import { createTutorial } from "./tutorial/tutorial";
import { releasesBetween } from "./tutorial/versions";
import { channelToKeep } from "./update-feed";
import {
  channelCanChange,
  checkStarts,
  promptStillOffers,
  restartChoice,
  updateNotice,
} from "./update-state";
import { createUpdater } from "./updater";
import { WHATS_NEW_TITLE } from "./whats-new";
import { createWindowLinker } from "./window-links";
import type { CapturedLink } from "./window-links";
import {
  appOrigin,
  pageUrl,
  preloadPath,
  rendererRoot,
  hardenEveryWebContents,
  secureSession,
} from "./window-security";
import { bringLinkedWindowForward } from "./windows-window";

const PRODUCT_NAME = "Inset Shelf";

const ignore = (): void => undefined;

/** Until the windows exist, no page can show a hint. */
const hiddenPage = (_page: string): boolean => false;

const APP_ID = "ch.inset.prototype.shelf";

const TOAST_EXCERPT = 80;

/** A waiting picture's thumbnail is this tall, twice the strip's height for sharp Retina pixels. */
const THUMB_HEIGHT_PX = 112;

const isMac = process.platform === "darwin";

const openHelp = (): void => {
  void shell.openExternal(HELP_URL);
};

/** What Send Feedback… tells the page about the app, and nothing from the shelf. */
const feedbackContext = (channel: UpdateChannel) => ({
  channel,
  platform: process.platform,
  systemVersion: process.getSystemVersion(),
  version: app.getVersion(),
});

/** A picture dragged out of Quick Capture and dropped on the shelf: Save puts it there, with its note. */
const PICTURE_IN_CAPTURE =
  "That picture waits in Quick Capture. Save the note to add it with its words.";

/**
 * How long the shelf waits for the quick read of the window in front (app, title and bounds, no
 * Apple Event) to dock beside it. The full read, which can wait on a busy browser for its address,
 * never holds the shelf: its source fills in once it is back.
 */
const SHELF_FRONT_READ_MS = 800;

/** A full read of the window in front back within this, as usual, is used at once: no "reading" mark flickers. */
const FULL_READ_READY_MS = 150;

/** How long a shelf or Quick Capture that opened by the quick read waits for the full one before it stops showing it as read. */
const LATE_SOURCE_MS = 15_000;

/** How long a screenshot that opens Quick Capture waits to read where it was taken: the app it came from is in front until then. */
const SOURCE_READ_MS = 800;

const delay = async (ms: number): Promise<void> => {
  await sleep(ms);
};

/** What the trials' log hears of a Double Shift's copy. */
const selectionEvent = (result: SelectionResult) => ({
  busy: result.kind === "busy",
  count: result.kind === "files" ? result.paths.length : 0,
  restored: result.restored,
  text: result.kind === "text" ? result.text : "",
  unchecked: result.unchecked,
  unreadable: result.kind === "unreadable",
});

/** Double Shift needs Accessibility on macOS only. */
const keyPermission = (running: boolean, trusted: boolean): Permission => {
  if (!isMac) {
    return "notNeeded";
  }

  return running && trusted ? "granted" : "missing";
};

const logRejected = (channel: string, reason: string): void => {
  console.warn(`Rejected IPC on ${channel}: ${reason}`);
};

const trayIconPath = (): string => {
  const base = app.isPackaged
    ? path.join(process.resourcesPath, "resources")
    : path.join(app.getAppPath(), "resources");

  if (isMac) {
    return path.join(base, "trayTemplate.png");
  }

  return path.join(
    base,
    nativeTheme.shouldUseDarkColorsForSystemIntegratedUI
      ? "tray-on-dark.png"
      : "tray.png"
  );
};

const excerpt = (text: string, max = TOAST_EXCERPT): string => {
  const line = text.replaceAll(/\s+/gu, " ").trim();

  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};

/** Electron reads an empty clipboard (or one it can't open) as one item with no formats: that is nothing to keep. */
const withFormats = (
  items: readonly ClipboardItem[]
): readonly ClipboardItem[] => items.filter((item) => item.types.length > 0);

const readClipboard = async (): Promise<readonly ClipboardItem[]> =>
  // oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment -- Electron builds the clipboard's items natively.
  withFormats(await clipboard.read());

/** The clipboard's change counter, so a read's private-mark check and its data are known to be one copy. */
const clipboardSequence = createSequenceReader(
  sequenceCommand(process.platform, process.env.SystemRoot)
);

/** The change counter each snapshot was read at. */
const snapshotSequences = new WeakMap<object, number>();

/**
 * The clipboard as it is, to be put back. A clipboard a password manager marked private (concealed or
 * transient) is not copied: the capture ends here, and the clipboard is left untouched. Rewriting it would
 * be the only way to keep it, and a rewrite without the marks would let clipboard managers record the
 * password. A clipboard that changed while it was read is no snapshot: ClipboardChangedError tells the
 * restore that a newer copy is there, so it is left alone.
 */
const snapshotClipboard = async (): Promise<readonly ClipboardContents[]> => {
  const read = await readUnconcealed(readClipboard, clipboardSequence.read);

  if (read === null) {
    throw new ClipboardChangedError();
  }

  snapshotSequences.set(read.contents, read.sequence);

  return read.contents;
};

/** A picture as PNG with its size; null when it is empty, as an unreadable one is. */
const decoded = (image: NativeImage): DecodedImage | null => {
  if (image.isEmpty()) {
    return null;
  }

  const { height, width } = image.getSize();

  return { heightPx: height, png: image.toPNG(), widthPx: width };
};

/**
 * The picture on the clipboard as PNG, else the path of a file copied in Finder or Explorer; null for
 * neither. One read checked for the private marks: a clipboard marked private, or one that changed while
 * it was read, gives nothing.
 */
const readClipboardUpload = async (): Promise<
  | { readonly kind: "png"; readonly png: Uint8Array }
  | { readonly kind: "file"; readonly path: string }
  | null
> => {
  const read = await readUnconcealed(
    readClipboard,
    clipboardSequence.read
  ).catch(() => null);

  if (read === null) {
    return null;
  }

  const picture = read.contents
    .map((entry) => entry["image/png"])
    .find((value) => value instanceof Blob);

  if (picture instanceof Blob) {
    return { kind: "png", png: new Uint8Array(await picture.arrayBuffer()) };
  }

  for (const entry of read.contents) {
    const type = COPIED_FILE_TYPES.find((known) => known in entry);
    const blob = type === undefined ? undefined : entry[type];

    if (blob instanceof Blob) {
      // oxlint-disable-next-line no-await-in-loop -- the first item holding a file.
      const text = await blob.text();
      const [url = ""] = text.split(/\r?\n/u);

      try {
        return { kind: "file", path: fileURLToPath(url.trim()) };
      } catch {
        return null;
      }
    }
  }

  return null;
};

/** Whether the clipboard still holds `snapshot`: its change counter hasn't moved since it was read. */
const stillHolds = async (
  snapshot: readonly ClipboardContents[]
): Promise<boolean> => {
  const at = snapshotSequences.get(snapshot);

  return at !== undefined && (await clipboardSequence.read()) === at;
};

/** The copied selection, from one read checked for the private marks (selection.ts). */
const readSelection = async (): Promise<CopiedSelection> => {
  const read = await readUnconcealed(readClipboard, clipboardSequence.read);

  if (read === null) {
    return { files: [], html: "", source: "", text: "" };
  }

  const { contents } = read;

  const { html, text } = await clipboardContent(contents);

  const entries = contents.map((entry) => ({
    getType: async (type: string) =>
      await Promise.resolve(entry[type] ?? new Blob([])),
    types: Object.keys(entry),
  }));

  const source = await copySource(entries).catch(() => "");
  const files = await copiedFilePaths(entries).catch(() => []);

  return { files, html, source, text };
};

/** Opens the chat or page an item came from in its desktop app, else (macOS only) just brings the app forward. */
const openInApp = async (
  name: string,
  context: ItemContext | null,
  chatLookups: boolean
): Promise<void> => {
  const stored = context?.appLink ?? null;

  // Reads ChatGPT's session index in ~/.codex only when the user allowed chat lookups.
  const lookups = gatedLookups(chatLookups, {
    // The title is a saved one, not a caption: an older build's names the thread as it is.
    chatGptLink: async (title) => await chatGptThreadLink(title, false),
    t3Title: t3ThreadTitle,
  });

  const found =
    (stored !== null && isAppLink(stored) ? stored : null) ??
    desktopLink(name, context?.url ?? null) ??
    (name === "ChatGPT"
      ? await lookups.chatGptLink(context?.title ?? null)
      : null);

  // Whatever its source, only a link of a shape the shelf makes is handed to the system.
  const link = found !== null && isAppLink(found) ? found : null;

  if (link !== null) {
    await shell.openExternal(link);
  } else if (isMac) {
    openApp(name);
  }
};

/** The note a new window link starts as: the windows' names, as details shows them, which the user can then edit. */
const linkText = (windows: readonly WindowRef[]): string =>
  windows.map(windowName).join(" · ");

/** Pages with a menu open, which then take every key themselves (src/renderer/lib/menu-keys.ts). */
const menus = createMenuOpenTracker<WebContents>();

/** The app menu, whose keys do nothing while the focused page has a menu open. */
const heldMenuTemplate = (
  ...args: Parameters<typeof appMenuTemplate>
): MenuItemConstructorOptions[] =>
  holdMenuBarKeys(appMenuTemplate(...args), () =>
    menus.isOpen(webContents.getFocusedWebContents())
  );

/**
 * Reopens a linked window: its page in the browser, its file revealed in
 * Finder or Explorer (never opened, so a script or app document cannot run),
 * else its app brought forward. On Windows a window that is still open is
 * brought to the front first, and the app's file is shown, never run. Every
 * target was read by main when the window was linked, never sent by a page,
 * and is checked again here.
 */
const reopenWindow = async (window: WindowRef): Promise<void> => {
  if (!isMac && (await bringLinkedWindowForward(window))) {
    return;
  }

  if (window.url !== null && /^https?:\/\//u.test(window.url)) {
    await shell.openExternal(window.url);

    return;
  }

  if (window.document !== null && isLocalAbsolutePath(window.document)) {
    shell.showItemInFolder(window.document);

    return;
  }

  if (window.appPath !== null) {
    if (isMac) {
      // Only an absolute *.app bundle is opened; anything else falls back to the app's name.
      if (openAppAt(window.appPath)) {
        return;
      }
    } else if (isLocalAbsolutePath(window.appPath)) {
      // Never executed: the app's file is only shown.
      shell.showItemInFolder(window.appPath);

      return;
    }
  }

  if (window.app !== null && isMac) {
    openApp(window.app);
  }
};

const pad = (value: number): string => String(value).padStart(2, "0");

/** Named like the system names its own: "Screenshot 2026-10-23 at 21.03.46.png" on macOS, "Screenshot 2026-10-23 210346.png" on Windows. */
/** The newest screenshot on its card, with what dragging it out needs. */
interface CardShot extends Shot {
  /** The name the system saved the screenshot under, else Screenshot.png: the card's drag hands out a PNG named after it. A Windows snip can get its file after its card. */
  name: string;
  readonly image: NativeImage;
  /** Names its picture for the card's page, and for no other. */
  readonly token: string;
}

const screenshotFileName = (when: Date): string => {
  const day = `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}`;
  const time = [when.getHours(), when.getMinutes(), when.getSeconds()].map(pad);

  return isMac
    ? `Screenshot ${day} at ${time.join(".")}.png`
    : `Screenshot ${day} ${time.join("")}.png`;
};

/** What an attached screenshot is called: as the system names a screenshot's file now, without its extension. */
const shotName = (): string => path.parse(screenshotFileName(new Date())).name;

/** A path in the folder that no file has yet: " 2", " 3"… before the extension when the name is taken. */
const freePath = async (folder: string, name: string): Promise<string> => {
  const { ext, name: stem } = path.parse(name);

  for (let attempt = 1; attempt < 100; attempt += 1) {
    const candidate = path.join(
      folder,
      attempt === 1 ? name : `${stem} ${attempt}${ext}`
    );

    try {
      // oxlint-disable-next-line no-await-in-loop -- each name is only tried once the one before it is taken.
      await access(candidate);
    } catch {
      return candidate;
    }
  }

  return path.join(folder, `${stem} ${Date.now()}${ext}`);
};

const setTimer = (run: () => void, ms: number): (() => void) => {
  const timer = setTimeout(run, ms);

  return () => {
    clearTimeout(timer);
  };
};

/** The window in front as a watch reads it, null when it is Inset's own or none; with `address`, its page too. */
const probeFront = async (
  address: boolean,
  chatLookups: boolean
): Promise<FrontRead | null> => {
  const front = await frontWindow(
    address ? { chatLookups, page: true } : { address: false, chatLookups }
  );

  return front.own || front.context === null
    ? null
    : { bounds: front.bounds, source: front.context };
};

const exists = async (file: string): Promise<boolean> => {
  try {
    await access(file);

    return true;
  } catch {
    return false;
  }
};

/**
 * Shows the picture the clipboard gave for a Windows snip and asks whether
 * it is the one just taken, in a box that has the keyboard (`askInFront`).
 */
const confirmSnip = async (
  png: Uint8Array,
  nudge: () => void
): Promise<boolean> => {
  const picture = nativeImage.createFromBuffer(Buffer.from(png));

  if (picture.isEmpty()) {
    return false;
  }

  const { width } = picture.getSize();

  const { response } = await askInFront(
    boxDesk(nudge),
    async (owner) =>
      await dialog.showMessageBox(owner, {
        buttons: ["Save", "Discard"],
        cancelId: 1,
        defaultId: 0,
        detail:
          "The clipboard changed while the snip was open. Save this picture only if it is the one you just snipped.",
        icon: width > 400 ? picture.resize({ width: 400 }) : picture,
        message: "Save this screenshot?",
        noLink: true,
        type: "question",
      })
  );

  return response === 0;
};

/** A picture to wait beside a note, with a thumbnail small enough to send to the page. */
const pendingShot = (
  image: NativeImage,
  via: PendingShot<NativeImage>["via"]
): PendingShot<NativeImage> => {
  const { height, width } = image.getSize();

  const thumb =
    height > THUMB_HEIGHT_PX
      ? image.resize({ height: THUMB_HEIGHT_PX, quality: "good" })
      : image;

  const attachment = {
    heightPx: height,
    id: randomUUID(),
    thumbUrl: thumb.toDataURL(),
    widthPx: width,
  };

  return {
    attachment:
      via === "drawing" ? { ...attachment, drawing: true } : attachment,
    image,
    via,
  };
};

const start = async (): Promise<void> => {
  await app.whenReady();

  app.setAboutPanelOptions({
    applicationName: PRODUCT_NAME,
    applicationVersion: app.getVersion(),
  });
  secureSession();
  hardenEveryWebContents();
  // T3 Code's development scheme is an app link only in a development run.
  allowDevAppLinks(!app.isPackaged);

  // Item 8: Windows has no menu bar for the frameless shelf to take the menu's
  // keys from, so every window reads them itself and runs the entry.
  if (!isMac) {
    app.on("browser-window-created", (_event, window) => {
      const contents = window.webContents;

      answerMenuKeys({
        // The drawing's own keys come first (no key reaches a window before the drawing's exists).
        keeps: (input) =>
          menus.isOpen(contents) ||
          (contents === drawing.webContents && isDrawingKey(input)),
        menu: () => Menu.getApplicationMenu()?.items ?? [],
        onKey: (listener) => {
          contents.on("before-input-event", listener);
        },
        run: (entry) => {
          // Electron types click as Function. It is an arrow function taking (event, focusedWindow, focusedWebContents).
          entry.click.call(undefined, undefined, window, contents);
        },
      });
    });
  }

  const dataDir = app.getPath("userData");

  const onboardingStore = createOnboardingStore(
    path.join(dataDir, "onboarding.json"),
    nodeStoreFs
  );

  // Decided before the stores below create their files, which an install from before setup has too.
  const isFirstRun = await firstRun(dataDir, onboardingStore);

  const failWrite = Number(e2eEnv("INSET_FAIL_NEXT_WRITE") ?? "0");

  const store = await openShelfStore(dataDir, {
    fs: failWrite > 0 ? failNextWrite(nodeStoreFs, failWrite) : nodeStoreFs,
    newSectionId: () => SectionIdSchema.parse(randomUUID()),
    now: () => new Date(),
  });

  const settings = await openSettingsStore(dataDir, nodeStoreFs);
  const shelfPlace = await openShelfPlaceStore(dataDir, nodeStoreFs);
  const feedback = await openFeedbackStore(dataDir, nodeStoreFs);

  /** The keyboard shortcuts as the user set them, the rest at their defaults. */
  const currentShortcuts = (): ShortcutMap =>
    resolveShortcuts(settings.current().shortcuts, isMac);

  // Not on Linux, where the synthetic copy has never been tried.
  const selectionCapture = isMac || process.platform === "win32";

  // Started now, so the first Double Shift finds the clipboard's change counter ready.
  if (selectionCapture) {
    clipboardSequence.start();
  }

  // macOS 27 renamed the Accessibility list the onboarding names.
  const macVersion = osMajor(process.getSystemVersion());

  const permissions = createPermissionChecks({
    desktopCapturer,
    osMajor: macVersion,
    platform: process.platform,
    setTimer,
    shell,
    systemPreferences,
  });

  const controller = createShelfController({
    deleteAttachment: store.deleteAttachment,
    env: {
      newItemId: () => ItemIdSchema.parse(randomUUID()),
      newSectionId: () => SectionIdSchema.parse(randomUUID()),
      now: () => new Date(),
    },
    initial: store.initial,
    restore: store.restorePrevious,
    save: store.save,
    setTimer,
    status: {
      feedbackCount: feedback.pending().length,
      floatOnTop: false,
      heldInPlace: shelfPlace.initial !== null,
      keys: keyPermission(true, permissions.granted("accessibility")),
      problem: store.recovered,
      quitPrompt: null,
      readOnly: store.readOnly,
      saveError: null,
      selectionCapture,
    },
  });

  // Set once the windows the tutorial hints in, and their IPC servers, exist.
  let pageVisible: (page: string) => boolean = hiddenPage;
  let emitTutorial: () => void = ignore;
  let holdScreenshotCard: () => void = ignore;
  let changeShelfSettings: (change: Partial<Settings>) => void = ignore;

  /**
   * The in-app tutorial (src/main/tutorial/): the Getting started checklist,
   * one-time hints and the walkthrough, on macOS and Windows alike.
   */
  const tutorial = createTutorial({
    examples: shelfTutorialExamples({
      controller,
      examples: () => shelfExamples(isMac, currentShortcuts()),
    }),
    firstRun: async () => await Promise.resolve(isFirstRun),
    hints: () => shelfHints(isMac, currentShortcuts()),
    home: HOME_PAGE,
    onChange: () => {
      emitTutorial();
    },
    onTaskSetup: (task) => {
      if (task === SHELF_TASK_IDS.screenshot) {
        changeShelfSettings({ screenshotCards: true });
      }
    },
    onHintShown: (hint) => {
      // The card goes on its own after a few seconds: it stays while its hint is read.
      if (hint.page === "screenshot") {
        holdScreenshotCard();
      }
    },
    pageVisible: (page) => pageVisible(page),
    store: createTutorialStore(
      path.join(dataDir, "tutorial.json"),
      nodeStoreFs
    ),
    doneText: checklistDoneText(isMac),
    tasks: () =>
      shelfTasks(isMac, currentShortcuts(), settings.current().screenshotCards),
    title: CHECKLIST_TITLE,
    whatsNew: {
      current: app.getVersion(),
      releases: changelog(isMac),
      title: WHATS_NEW_TITLE,
      yours: feedback.isYours,
    },
    warn: (message) => {
      console.warn(message);
    },
  });

  await tutorial.load();

  const staging = createDragStaging(app.getPath("temp"));
  const clipboardStaging = createClipboardStaging(app.getPath("temp"));
  const shotStaging = createShotStaging(app.getPath("temp"));
  const opened = createOpenedStaging(app.getPath("temp"));

  /** An entry that goes takes its dragged and its opened copies with it. */
  const clearCopies = (id: ItemId): void => {
    staging.clear(id);
    opened.clear(id);
  };

  staging.clear();
  opened.clear();

  let tray: ShelfTray | null = null;

  const refreshTray = (): void => {
    tray?.refresh();
  };

  const shelf = createShelfWindow({
    heldPlace: shelfPlace.initial,
    preload: preloadPath("shelf"),
    url: pageUrl("shelf"),
  });

  menus.watch(shelf.webContents, shelf.dialogParent);

  if (isMac) {
    // The shelf stays on the Space it opened on; leaving that Space closes it, so an open shelf is one the user sees.
    systemPreferences.subscribeWorkspaceNotification(
      "NSWorkspaceActiveSpaceDidChangeNotification",
      () => {
        shelf.leaveSpace();
      }
    );
  }

  const updateChannel = () =>
    effectiveUpdateChannel(settings.current(), app.getVersion());

  const updater = createUpdater(updateChannel);

  const automaticCheck = createAutomaticUpdateCheck();
  // An update the hourly check found waits here for the shelf to open.
  const heldOffer = createHeldUpdateOffer();

  /** The version the user chose, in the update prompt, to restart into once downloaded. */
  let installAfterDownload: string | null = null;

  const offerUpdate = async (version: string): Promise<void> => {
    const text = updatePromptText(app.getVersion(), version);

    if (isMac) {
      app.focus({ steal: true });
    }

    const { response } = await dialog.showMessageBox({
      buttons: [...text.buttons],
      cancelId: 1,
      defaultId: 0,
      detail: text.detail,
      message: text.message,
      noLink: true,
      type: "info",
    });

    // On Windows an old prompt can stay open while a newer one offers another channel's update.
    if (!promptStillOffers(version, updater.state())) {
      return;
    }

    if (response === 0) {
      updater.download();
      installAfterDownload = restartChoice(version, updater.state());
    } else {
      // Asleep until the next hourly check, which offers the latest version at the next opening.
      updater.dismiss();
    }
  };

  // The shelf opened while a refresh was looking: its offer is made once the refresh is done.
  let openedDuringRefresh = false;

  const offerHeldUpdate = (): void => {
    // A refresh may name a newer release: the offer stays held until it has finished.
    if (updater.refreshing()) {
      openedDuringRefresh = true;

      return;
    }

    openedDuringRefresh = false;

    const version = heldOffer.take(updater.state());

    if (version !== null) {
      void offerUpdate(version);
    }
  };

  // The window the shelf last docked to, kept for when Inset itself is in front.
  let lastTarget: Rect<"screen"> | null = null;

  // The window the recall pill showing now was shown for, so a click on it opens the shelf there.
  let recalledFrom: ItemContext | null = null;
  // Set once the shelf's IPC server exists.
  let emitShelfView: () => void = ignore;
  let emitCheckedOff: (ids: readonly ItemId[]) => void = ignore;

  // Counts the shelf's openings, so a source read late goes only to the opening it was read for.
  let shelfOpening = 0;
  // The shelf opened before the full read of the window beside it was back.
  let shelfHereLoading = false;

  const shelfHere = createShelfHere({
    arrived: (bounds) => {
      lastTarget = bounds;
    },
    changed: () => {
      // The shelf follows another window now: the late source of the one it opened beside no longer counts.
      if (shelfHereLoading) {
        shelfOpening += 1;
        shelfHereLoading = false;
      }

      emitShelfView();
    },
    doc: () => controller.view().doc,
    idleSeconds: () => powerMonitor.getSystemIdleTime(),
    probe: async (address) =>
      await probeFront(address, settings.current().chatLookups),
    setTimer,
    visible: () => shelf.isVisible(),
  });

  const home = app.getPath("home");

  /** What the shelf's page is shown: the shelf, what is from the window beside it, the home folder paths show from, the editors whose items open, and whether a chat is looked up by its title. */
  const pageView = () => {
    const view = controller.view();

    return {
      ...view,
      chatLookups: settings.current().chatLookups,
      editors: EDITORS,
      here: shelfHere.here(),
      hereLoading: shelfHereLoading,
      home,
    };
  };

  /**
   * Docks to the window in front, read before the shelf takes any focus.
   * After a capture or a drawing, Inset's own window is in front: the shelf
   * goes back beside the window it was docked to.
   */
  const showShelf = async (
    options: { readonly dock?: boolean; readonly offerUpdate?: boolean } = {}
  ): Promise<void> => {
    // Until the first-run onboarding finishes, opening Inset Shelf brings setup back where it left off.
    // oxlint-disable-next-line no-use-before-define -- the onboarding is made below.
    if (!onboarding.settled()) {
      // oxlint-disable-next-line no-use-before-define -- the onboarding is made below.
      onboarding.resume();

      return;
    }

    const offersUpdate = options.offerUpdate ?? true;

    // From the notification area, the window in front is a part of the taskbar.
    if (options.dock === false) {
      shelfOpening += 1;
      shelfHereLoading = false;
      // No window to be from: the last opening's window must not name a note typed now.
      shelfHere.opened(null);
      emitShelfView();
      shelf.show(null);

      if (offersUpdate) {
        offerHeldUpdate();
      }

      return;
    }

    // Both reads start now, while the window to dock to is in front. The full one can wait on that
    // app, as a browser asked for its page's address: the shelf opens by the quick one (no address)
    // and the source fills in once the full one is back, with a quiet "reading" mark meanwhile.
    const full = frontWindow({ chatLookups: settings.current().chatLookups });
    const quick = frontWindow({ address: false });

    const ready = await settleWithin(full, FULL_READ_READY_MS, delay);

    const front =
      ready ??
      (await settleWithin(quick, SHELF_FRONT_READ_MS, delay)) ??
      // No read in time: the shelf opens beside the window it was last docked to.
      OWN_FRONT;

    shelfOpening += 1;
    const opening = shelfOpening;

    shelfHere.opened(front.own ? null : front.context);
    shelfHereLoading = ready === null && !front.own;
    emitShelfView();

    if (front.bounds !== null) {
      lastTarget = front.bounds;
    }

    shelf.show(front.own ? lastTarget : front.bounds);

    if (offersUpdate) {
      offerHeldUpdate();
    }

    if (shelfHereLoading) {
      // Not awaited: whoever opened the shelf goes on at once.
      void fillShelfSource(full, opening, front.id);
    }
  };

  /** The full read, back late, gives the opening its source: the page or file the quick read left out. */
  const fillShelfSource = async (
    full: Promise<FrontWindow>,
    opening: number,
    frontId: number | null
  ): Promise<void> => {
    const late = await settleWithin(full, LATE_SOURCE_MS, delay);

    // Another opening since, or the shelf closed: this one's source no longer counts.
    if (opening !== shelfOpening) {
      return;
    }

    shelfHereLoading = false;

    // The same window the shelf opened beside, now with its page or file.
    if (late !== null && !late.own && late.id === frontId) {
      shelfHere.opened(late.context);
    }

    emitShelfView();
  };

  const toggleShelf = async (): Promise<void> => {
    if (shelf.isFocused()) {
      shelf.hide();
    } else {
      await showShelf();
    }
  };

  /** A window closing over the open shelf gives it the keyboard back. */
  const focusShelf = (): boolean => {
    if (!shelf.isVisible()) {
      return false;
    }

    shelf.focus();

    return true;
  };

  const drawing = createDrawingWindow({
    handOff: focusShelf,
    preload: preloadPath("drawing"),
    url: pageUrl("drawing"),
  });

  menus.watch(drawing.webContents, drawing.dialogParent);

  // Set once the IPC servers exist; nothing can quit before then.
  let askPageToSettle: (seq: number) => void = ignore;
  // Set once the onboarding exists.
  let onQuitCancelled: () => void = ignore;
  // Whether the update channel can change follows the updater and the quit guard, both made first.
  let updateRestChanged: () => void = ignore;
  let askDrawingToSave: () => void = ignore;

  // Quitting first asks the shelf page for an edit still being typed; it answers once it has sent it.
  const pageSettle = createPageSettle((seq) => {
    askPageToSettle(seq);
  });

  const toast = createToastWindow({
    receiptEnded: (token) => {
      // oxlint-disable-next-line no-use-before-define -- the receipt is made with the capture flow, below.
      if (receipt?.token === token) {
        // oxlint-disable-next-line no-use-before-define -- the receipt is made with the capture flow, below.
        endReceipt();
      }
    },
    openShelf: (item) => {
      // A receipt clicked is gone: its key no longer writes on it.
      // oxlint-disable-next-line no-use-before-define -- the receipt is made with the capture flow, below.
      endReceipt();
      void (async () => {
        await showShelf();

        if (item !== null) {
          controller.focus(item);
        }
      })();
    },
    // The click made the pill, or nothing, the window in front: the shelf opens at the place the pill was shown for.
    openRecall: ({ ids, label, window }) => {
      shelfOpening += 1;
      shelfHereLoading = false;
      shelfHere.recalled(recalledFrom, { ids, label });
      emitShelfView();

      if (window !== null) {
        lastTarget = window;
      }

      shelf.show(lastTarget);
    },
    preload: preloadPath("toast"),
    recallEnded: (place, how) => {
      // oxlint-disable-next-line no-use-before-define -- recall watches input, so it is made with the key monitor.
      recall.ended(place, how);
    },
    url: pageUrl("toast"),
  });

  /**
   * Send Feedback…: opens the feedback page with a new random code, kept once
   * the browser has opened, so What's new can say "You asked for this" when
   * a change ships because of it. Notes an earlier version saved with
   * "#feedback" go into the form instead, as many as fit in one link; they
   * leave the app once the browser has opened, and the rest wait for the
   * next Send.
   */
  const handOffFeedback = async (): Promise<void> => {
    const context = feedbackContext(updateChannel());
    const batch = feedback.nextBatch(fitsFeedbackUrl(context));
    const code = batch.notes.length === 0 ? newFeedbackCode() : null;

    try {
      await shell.openExternal(
        feedbackUrl({
          ...context,
          notes: code === null ? batch.notes : [{ code, text: "" }],
        })
      );
    } catch (error) {
      logRejected("sendFeedback", String(error));
      toast.send({
        title:
          code === null
            ? "The feedback page could not open. Your notes are still waiting."
            : "The feedback page could not open.",
        tone: "failed",
        type: "notified",
      });

      return;
    }

    try {
      await (code === null
        ? feedback.markSent(batch)
        : feedback.keepCode(code));
    } catch (error) {
      // The form has them; at worst waiting notes show again at the next Send.
      logRejected("sendFeedback", String(error));
    }

    controller.setStatus({ feedbackCount: feedback.pending().length });
  };

  let feedbackSending = false;

  const sendFeedback = (): void => {
    // One handoff at a time, so two quick Sends can't put the same notes in two forms.
    if (feedbackSending) {
      return;
    }

    feedbackSending = true;
    void (async () => {
      try {
        await handOffFeedback();
      } finally {
        feedbackSending = false;
      }
    })();
  };

  // Bound once the settings server exists.
  let settingsFocused: () => void = ignore;

  const settingsWindow = createSettingsWindow({
    handOff: focusShelf,
    onFocus: () => {
      settingsFocused();
    },
    preload: preloadPath("settings"),
    url: pageUrl("settings"),
  });

  const hasOtherVisibleWindow = (except?: WebContents): boolean =>
    BrowserWindow.getAllWindows().some(
      (window) =>
        !window.isDestroyed() &&
        window.isVisible() &&
        window.webContents !== except &&
        window.webContents !== toast.webContents
    );

  const captureSections = () => {
    const { doc } = controller.view();

    const sections: readonly SectionSummary[] = doc.sections.map(
      ({ id, name }) => ({ id, name })
    );

    return {
      activeSectionId: doc.activeSectionId,
      sections,
    };
  };

  // The global keys are made further down; this reads their state once they are.
  const globalKeyState = {
    unavailable: (): readonly ShortcutId[] => [],
  };

  // Raw accelerators: the menus format them, and match them against a key pressed while open.
  const addMenuShortcuts = (): AddMenuShortcuts => {
    const keys = currentShortcuts();

    return {
      attachFiles: keys.attachFiles,
      description: keys.description,
      due: keys.due,
      newDrawing: keys.newDrawing,
      newWindowLink: keys.newWindowLink,
      steps: keys.steps,
      takeScreenshot: keys.takeScreenshot,
      // Unavailable when another app holds the global key: nothing to show.
      toggleShelf: globalKeyState.unavailable().includes("toggleShelf")
        ? null
        : keys.toggleShelf,
    };
  };

  const sectionNameFor = (sectionId?: SectionId): string => {
    const { doc } = controller.view();
    const target = resolveSectionId(doc, sectionId);

    return (
      doc.sections.find((section) => section.id === target)?.name ?? "the shelf"
    );
  };

  const savedTo = (sectionId?: SectionId): string =>
    `Saved to ${sectionNameFor(sectionId)}`;

  /**
   * Says what was saved, in `title`'s words, once the disk holds it; says why
   * not when it doesn't. A click on it opens the shelf at that item.
   */
  const noticeSaved = (item: ItemId | null, title: string): void => {
    const saved = savedNotice({
      item,
      title,
      written: withinWait(
        controller.persisted(controller.snapshot().rev),
        setTimer
      ),
    });

    void (async () => {
      const notice = await saved;

      e2eLog("noticeSent", {
        text: notice.title,
        tone: notice.tone,
        via: "toast",
      });

      toast.send(notice);
    })();
  };

  let screenshotContents: WebContents | null = null;

  const archiveWindow = createArchiveWindow({
    handOff: focusShelf,
    preload: preloadPath("archive"),
    url: pageUrl("archive"),
  });

  const changelogWindow = createChangelogWindow({
    handOff: focusShelf,
    preload: preloadPath("changelog"),
    url: pageUrl("changelog"),
  });

  // Every release up to the installed one: notes written ahead of a release stay out until it ships.
  const changelogView = (): ChangelogView => ({
    current: app.getVersion(),
    releases: showReleases(
      releasesBetween(changelog(isMac), "0.0.0", app.getVersion()),
      feedback.isYours
    ),
  });

  serveContract(
    changelogContract,
    {
      close: () => {
        changelogWindow.close();
      },
      getView: changelogView,
    },
    {
      appOrigin: appOrigin(),
      ipc: ipcMain,
      onRejected: logRejected,
      target: () => changelogWindow.webContents,
    }
  );

  let archiveQuerySeq = 0;
  let archiveQuery: ArchiveView["initialQuery"] = null;

  const archiveView = (): ArchiveView => ({
    doc: controller.view().doc,
    editors: EDITORS,
    home,
    initialQuery: archiveQuery,
  });

  const screenshotCard = createScreenshotWindow({
    hasOtherVisibleWindow: () =>
      hasOtherVisibleWindow(screenshotContents ?? undefined),
    preload: preloadPath("screenshot"),
    url: pageUrl("screenshot"),
  });

  screenshotContents = screenshotCard.webContents;
  menus.watch(screenshotCard.webContents, screenshotCard.dialogParent);

  let captureContents: WebContents | null = null;
  const keyMonitor = createKeyMonitor();

  // The Quick Capture page (by seq) the window-link picker now links windows for, while it is open; set with the picker.
  let pickerCapture: number | null = null;
  // Whether the picker is up; set once it exists.
  let pickerVisible: (() => boolean) | null = null;

  const captureWindow = createCaptureWindow({
    // Link Window…'s picker takes the focus from Quick Capture, which waits under it with its draft.
    heldOpen: () => pickerCapture !== null && pickerVisible?.() === true,
    hasOtherVisibleWindow: () =>
      hasOtherVisibleWindow(captureContents ?? undefined),
    // Only Windows ties the keyboard to the last input.
    nudge: isMac ? ignore : keyMonitor.nudge,
    preload: preloadPath("capture"),
    url: pageUrl("capture"),
  });

  captureContents = captureWindow.webContents;
  menus.watch(captureWindow.webContents, captureWindow.dialogParent);

  // Set once the shelf's IPC server exists; a toast in the shelf, or the native one while it is hidden. `show`: the item the shelf's toast offers to show from open details.
  let notify: (message: string, tone?: NoticeTone, show?: ItemId) => void = (
    message,
    tone = "done"
  ) => {
    e2eLog("noticeSent", { text: message, tone, via: "toast" });
    toast.send({ title: message, tone, type: "notified" });
  };

  /** Where main may look for a code item's file with no chance of a system prompt (src/main/quiet-disk.ts). */
  const codeDisk = quietDisk({ home });

  const openCodeItem = async (
    name: string | null,
    place: CodePlace,
    text: string | null
  ): Promise<void> => {
    await openCode(name, place, text, EDITORS, {
      bringForward: async (address) => {
        const editor = await app.getApplicationInfoForProtocol(address);

        openAppAt(editor.path);
      },
      fileIsThere: async (file) => await fileIsThere(file, codeDisk),
      lineOf: async (file, captured) =>
        await lineInFile(file, captured, codeDisk),
      notify: (message) => {
        notify(message, "failed");
      },
      onNetwork: async (file) => isMac && (await onNetworkMount(file)),
      open: async (address) => {
        await shell.openExternal(address);
      },
      registered: (address) =>
        app.getApplicationNameForProtocol(address) !== "",
      reveal: (file) => {
        shell.showItemInFolder(file);
      },
    });
  };

  /**
   * Opens where an item came from, or a link in it. Run only through
   * `contained`: a step here may throw or reject.
   */
  const openSource = async (id: ItemId, url?: string): Promise<void> => {
    const item = controller.item(id);
    const context = item?.context ?? null;

    // An item from a code editor opens its file there again, by an address only main builds.
    if (url === undefined && context !== null && context.code !== null) {
      await openCodeItem(context.app, context.code, wordsToFind(item));

      return;
    }

    const fromApp = openingApp(context, isMac, EDITORS);

    // With chat lookups off no thread is looked up: the item's page opens below, when it has one.
    const threadTitle =
      url === undefined
        ? chatGptTitleToFind(
            context,
            isMac,
            settings.current().chatLookups,
            EDITORS
          )
        : null;

    if (threadTitle !== null) {
      await openThreadByTitle(threadTitle, context?.url ?? null, {
        // Strict, as for a caption: a title that names two threads opens neither. ChatGPT's session index is read only when the user allowed chat lookups.
        find: async (title) =>
          await gatedLookups(settings.current().chatLookups, {
            chatGptLink: async (caption) =>
              await chatGptThreadLink(caption, true),
            t3Title: t3ThreadTitle,
          }).chatGptLink(title),
        open: async (address) => {
          await shell.openExternal(address);
        },
        registered: (address) =>
          isAppLink(address) &&
          app.getApplicationNameForProtocol(address) !== "",
      });

      return;
    }

    // An item from a desktop app (ChatGPT, Claude…) opens there again, at its chat or page when the app has a link for it.
    if (url === undefined && fromApp !== null) {
      await openInApp(fromApp, context, settings.current().chatLookups);

      return;
    }

    const target = pageToOpen(item, url);

    if (target !== null) {
      await shell.openExternal(target);
    }
  };

  // Pictures and files attached to an item after capture (attachments.ts).
  const attachments = createAttachments({
    apply: (op) => controller.apply(op),
    clipboard: async () => {
      const upload = await readClipboardUpload();

      if (upload?.kind !== "png") {
        return upload;
      }

      const image = decoded(
        nativeImage.createFromBuffer(Buffer.from(upload.png))
      );

      return image === null ? null : { image, kind: "image" };
    },
    copyAttachment: store.copyAttachment,
    decodeImage: (bytes) =>
      decoded(nativeImage.createFromBuffer(Buffer.from(bytes))),
    deleteAttachment: store.deleteAttachment,
    isCopied: (file) =>
      clipboardStaging.contains(file) || opened.contains(file),
    isStaged: staging.contains,
    item: controller.item,
    newAttachmentId: () => AttachmentIdSchema.parse(randomUUID()),
    now: () => new Date(),
    readImage: (file) => decoded(nativeImage.createFromPath(file)),
    stat: async (file) => {
      const info = await stat(file);

      return { isFile: info.isFile(), size: info.size };
    },
    writeAttachment: async (png) => await store.writeAttachment(png),
  });

  /** Makes the card's screenshot an entry with the composer's words, in its section or the one new entries go to, its picture named "Screenshot"; the trials' log and the tutorial's screenshot step hear of it. */
  const addShotItem = (image: ShelfImage, caption: ShotCaption) => {
    const attachment: AttachedImage = {
      addedAt: new Date().toISOString(),
      id: AttachmentIdSchema.parse(randomUUID()),
      image,
      kind: "image",
      name: ENTRY_KIND.screenshot,
      pins: [],
    };

    const id = controller.apply({
      attachments: [attachment],
      context: caption.context ?? null,
      sectionId: caption.sectionId,
      text: caption.note,
      type: "addAttached",
      via: "screenshot",
    });

    if (id === null) {
      return null;
    }

    e2eLog("itemAdded", { attachments: 1, itemId: id, via: "screenshot" });
    tutorial.complete(SHELF_TASK_IDS.screenshot);

    return { attachment: attachment.id, item: id };
  };

  /** The screenshot attached to an item, named as the system names a screenshot. */
  const attachShotTo = (image: ShelfImage, id: ItemId) =>
    attachResult(
      attachments.attachTo(id, [{ image, kind: "image", name: shotName() }])
    );

  /** The section an item is in, as a notice names it. */
  const sectionName = (id: ItemId): string => {
    const { doc } = controller.view();
    const sectionId = controller.item(id)?.sectionId ?? doc.activeSectionId;

    return (
      doc.sections.find((section) => section.id === sectionId)?.name ??
      "the shelf"
    );
  };

  /**
   * The card's screenshot is saved to `to`: a notice says where it is, by
   * the section's name or the item's words, and offers to show a new item
   * from open details. A drop on an item also ends the tutorial's
   * screenshot step here; Add to Shelf ended it when its row was made.
   */
  const shotAdded = (to: ShotSaveTo, id: ItemId): void => {
    if (to === "shelf") {
      notify(`Added to ${sectionName(id)}`, "done", id);

      return;
    }

    const item = controller.item(id);

    tutorial.complete(SHELF_TASK_IDS.screenshot);
    notify(
      item === undefined
        ? "Added to the item"
        : `Added to “${excerpt(itemText(item))}”`
    );
  };

  /** The card's own add saved its screenshot: the visible shelf shows a new row, or keeps open details, and a notice says where it is. */
  const shotLanded = (to: ShotSaveTo, id: ItemId): void => {
    if (to === "shelf" && shelf.isVisible()) {
      controller.focus(id, { keepDetails: true });
    }

    shotAdded(to, id);
  };

  const shotSaves = createShotSaves<CardShot>({
    addItem: addShotItem,
    apply: (op) => {
      controller.apply(op);
    },
    attach: attachShotTo,
    card: {
      hide: screenshotCard.hide,
      holdForSave: screenshotCard.holdForSave,
      isVisible: screenshotCard.isVisible,
      show: (view) => {
        // The preview leaves the keyboard in the app in front; its note is written in Quick Capture.
        screenshotCard.show(
          { ...view, ...captureSections(), shortcuts: addMenuShortcuts() },
          shelf.bounds()
        );
      },
      update: screenshotCard.update,
      view: screenshotCard.view,
    },
    doc: () => controller.snapshot().doc,
    dropPicture: (file) => {
      void store.deleteAttachment(file);
    },
    imageUrl: (current) => insetUrl.shot(current.token),
    item: controller.item,
    notify: (message, tone) => {
      notify(message, tone);
    },
    comesBack: controller.comesBack,
    onWrite: controller.onWrite,
    persisted: async () =>
      await controller.persisted(controller.snapshot().rev),
    refusal: (id) => {
      const state = controller.copyState([id], controller.snapshot().doc);

      return state.kind === "failed" ? state.message : null;
    },
    saved: shotAdded,
    scale: () =>
      screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).scaleFactor,
    setTimer,
    stored: controller.stored,
    writePicture: async (png) => await store.writeAttachment(png),
  });

  let shotSeq = 0;

  // The window in front as the newest screenshot came: its card's source chip, saved with it unless removed.
  let shotSource: {
    readonly seq: number;
    /** The read, which a save made before it ends waits for. */
    readonly read: Promise<ItemContext | null>;
    /** What it read, once it has. */
    context: ItemContext | null;
  } | null = null;

  /** The source a save of screenshot `seq` keeps, read already: none once its chip was removed, or for an older card. */
  const shotContextNow = (
    seq: number,
    keepSource: boolean | undefined
  ): ItemContext | null =>
    keepSource !== false && shotSource?.seq === seq ? shotSource.context : null;

  /** As shotContextNow, once the read of where the screenshot was taken has ended. */
  const shotContext = async (
    seq: number,
    keepSource: boolean | undefined
  ): Promise<ItemContext | null> => {
    if (keepSource === false || shotSource?.seq !== seq) {
      return null;
    }

    return await shotSource.read;
  };

  // Until when a screenshot taken from Quick Capture is still being saved: its snip, on Windows, is no card.
  let cardsHeldUntil = 0;

  const screenshots = createScreenshotWatcher({
    onSaved: (image, file) => {
      const shot = shotSaves.shot();

      // The card stays as it is, with whatever the user did with it; only a drag out of it is named anew.
      if (shot?.image === image) {
        shot.name = path.basename(file);
      }
    },
    onScreenshot: (image, file) => {
      if (!settings.current().screenshotCards || Date.now() < cardsHeldUntil) {
        return;
      }

      shotSeq += 1;

      const seq = shotSeq;

      // A screenshot taken with the system's keys, and noticed, is the screenshot task done.
      tutorial.complete(SHELF_TASK_IDS.screenshot);

      // Read before the card shows, while the app it was taken in is still in front; a macOS file
      // the floating thumbnail held back may come after the user moved on, and gets no source.
      const read = shotFromFront(file, Date.now(), process.platform)
        ? (async () => {
            const { context } = await frontWindow({
              chatLookups: settings.current().chatLookups,
              page: true,
            });

            return context;
          })()
        : Promise.resolve(null);

      shotSource = { context: null, read, seq };

      // With "Write a note on the last capture" empty (the default), a screenshot opens Quick Capture
      // with the picture waiting beside the note, as Double Shift opens it on a selection; set, the
      // preview shows alone and leaves the keyboard where it is.
      if (writeKey() === null) {
        void shotIntoCapture(image, file, seq, read);

        return;
      }

      showPreview(image, file, seq, read);
    },
    sequence: clipboardSequence.read,
  });

  /** The screenshot preview beside the shelf: the picture, Add to Shelf, Copy and its corner actions, without the keyboard. */
  const showPreview = (
    image: NativeImage,
    file: string | null,
    seq: number,
    read: Promise<ItemContext | null>
  ): void => {
    const { height, width } = image.getSize();

    shotSaves.show({
      heightPx: height,
      image,
      name: file === null ? "Screenshot.png" : path.basename(file),
      png: image.toPNG(),
      seq,
      token: randomUUID().replaceAll("-", ""),
      widthPx: width,
    });

    void (async () => {
      const context = await read;

      // A newer screenshot replaced this card meanwhile.
      if (shotSource?.seq === seq) {
        shotSource.context = context;
        // A drop on the shelf saves it with where it was taken.
        shotSaves.draft(seq, { context });

        if (screenshotCard.view()?.seq === seq) {
          screenshotCard.update({ source: context });
        }
      }
    })();

    const bounds = screenshotCard.bounds();

    e2eLog("screenshotShown", {
      bounds,
      workArea: screen.getDisplayMatching(bounds).workArea,
    });
  };

  /**
   * A screenshot that opens Quick Capture: where it was taken is read first, while that app is
   * still in front (for at most a moment), then the picture joins the note being written, or starts
   * one. When the note has no room, or the open capture doesn't answer, the preview keeps it.
   */
  const shotIntoCapture = async (
    image: NativeImage,
    file: string | null,
    seq: number,
    read: Promise<ItemContext | null>
  ): Promise<void> => {
    const context = await Promise.race([
      read,
      (async () => {
        await delay(SOURCE_READ_MS);

        return null;
      })(),
    ]);

    const place = await planJoin(1);

    if (place === null || place.kind === "full" || shotSeq !== seq) {
      showPreview(image, file, seq, read);

      return;
    }

    const taken = pendingShot(image, "screenshot");

    captureShots.add(taken);
    applyJoin(place, { attachments: [taken.attachment] }, { source: context });
    e2eLog("screenshotInCapture", { kind: place.kind });
  };

  /**
   * Add a Note on the preview, or a key typed on it: the screenshot moves to Quick Capture with
   * the key's words, joining the note being written or starting one where it was taken. Already on
   * the shelf, Quick Capture opens on its item instead, so it is never saved twice.
   */
  const shotToCapture = async (seq: number, text: string): Promise<void> => {
    if (screenshotCard.view()?.seq !== seq) {
      return;
    }

    const context = await shotContext(seq, true);
    const place = await planJoin(1);

    if (place === null || place.kind === "full") {
      notify(
        place === null
          ? "Quick Capture didn’t answer. Try again."
          : `A note holds at most ${ATTACHMENTS_MAX} pictures.`,
        "failed"
      );

      return;
    }

    const moved = shotSaves.toCapture(seq);

    if (moved === null) {
      return;
    }

    if (moved.kind === "placed") {
      await writeOnSaved({
        frontId: null,
        id: moved.item,
        selection: null,
        source: context,
      });

      return;
    }

    const taken = pendingShot(moved.shot.image, "screenshot");

    captureShots.add(taken);
    applyJoin(
      place,
      { attachments: [taken.attachment], text },
      { source: context }
    );
  };

  handleInsetProtocol({
    // Only images are shown in the shelf; other attached files are never served to a page.
    attachmentFile: (file) =>
      file.endsWith(".png") ? store.attachmentPath(file) : null,
    shot: (token) => {
      const shot = shotSaves.shot();

      return shot !== null && shot.token === token ? shot.png : null;
    },
    rendererRoot: rendererRoot(),
  });

  // Every copy goes through this gate: a copy of items waits for the disk, and copies nothing when the save failed.
  const gate = createCopyGate({
    clipboard,
    copyState: controller.copyState,
    discards: controller.discards,
    onWrite: screenshots.ignoreClipboard,
    persisted: async (rev) =>
      await withinWait(controller.persisted(rev), setTimer),
    readOnly: store.readOnly,
    snapshot: controller.snapshot,
    toItem: (data) => new ClipboardItem(data),
  });

  /**
   * Says how adding went, as Double Shift does: once the disk holds what was
   * added, and naming each file that couldn't be added and why.
   */
  const noticeAdded = async (
    added: number,
    tried: number,
    problems: readonly string[],
    noun: "file" | "picture" = "file"
  ): Promise<AddedNotice> => {
    if (added > 0) {
      const written = await withinWait(
        controller.persisted(controller.snapshot().rev),
        setTimer
      );

      if (!written.ok) {
        notify(written.message, "failed");

        return { headline: written.message, reasons: [], tone: "failed" };
      }
    }

    const notice = addedNotice(added, tried, problems, noun);

    notify(noticeText(notice), notice.tone);

    return notice;
  };

  /**
   * Adds files in the order given, as entries of up to 12 each; the last
   * entry made is shown, and a notice says how it went. Fails, naming each
   * file that couldn't be added, when any couldn't. `added` counts the files
   * the shelf took, and `notice` is what the user was told, null when there
   * was nothing to add.
   */
  const addFiles = async (
    paths: readonly string[]
  ): Promise<
    ActionResult & {
      readonly added: number;
      readonly notice: AddedNotice | null;
    }
  > => {
    const { added, entries, problems, tried } =
      await attachments.newEntries(paths);

    const last = entries.at(-1);

    if (last !== undefined) {
      e2eLog("itemAdded", {
        attachments: controller.item(last)?.attachments.length ?? 0,
        itemId: last,
        via: "added",
      });
      controller.focus(last);
    }

    const notice = tried > 0 ? await noticeAdded(added, tried, problems) : null;

    return problems.length === 0
      ? { added, notice, ok: true }
      : { added, message: problems.join(" "), notice, ok: false };
  };

  /** Files selected in Explorer or Finder are saved as dropping them on the shelf would; resolves to the notice the user was told. */
  const saveSelectedFiles = async (
    paths: readonly string[]
  ): Promise<AddedNotice | null> => {
    const { added, notice } = await addFiles(paths);

    if (added > 0) {
      tutorial.complete(SHELF_TASK_IDS.doubleShift);
    }

    return notice;
  };

  let capturingSelection = false;
  // The banner the last Double Shift set: a later tap clears only that one.
  let selectionBannerSet: string | null = null;
  // The line the last unread Double Shift showed in Quick Capture: a later tap that reads the selection takes it back.
  let captureLineSaid: string | null = null;

  // Set once the shelf's IPC server exists; menus built before then only reach it later.
  let sendCommand: ((command: ShelfCommand) => void) | null = null;

  // Likewise for the capture page's server.
  let sendCaptureCommand: ((command: CaptureCommand) => void) | null = null;

  interface CapturedSelection {
    readonly context: ItemContext | null;
    readonly html: string | null;
    readonly text: string;
  }

  /** A window linked in Quick Capture, waiting for its note, with the picker's picture of it for the page. */
  interface LinkedWindow {
    readonly window: WindowRef;
    readonly thumbUrl: string;
  }

  /** Where Quick Capture opened from: the window in front, read as it opened. */
  interface CaptureOrigin {
    readonly source: ItemContext | null;
    /** Its system id, to preselect it in Link Window…'s picker. */
    readonly frontId: number | null;
    /** The full read, still out: `source` is the quick read's (no page address) until it is back. */
    readonly late?: Promise<FrontWindow>;
    /** The quick read, still out too: `source` is empty until it is back. */
    readonly early?: Promise<FrontWindow>;
  }

  const NO_ORIGIN: CaptureOrigin = { frontId: null, source: null };

  /** The Quick Capture open now, as main holds it. */
  interface PendingCapture {
    readonly seq: number;
    readonly selection: CapturedSelection | null;
    /** Saved as the note's source unless its chip is removed; the selection's own source when there is one. */
    readonly source: ItemContext | null;
    readonly frontId: number | null;
    /** The full read of where it opened from is still out: the page shows its source as being read. */
    readonly sourceLoading?: boolean;
    /** Windows linked to the note so far, in the order linked. */
    readonly windows: readonly LinkedWindow[];
    /** Opened from the stash: its Save or Dismiss ends the stash, and its next action replaces it. */
    readonly fromStash: boolean;
    readonly draft: CaptureDraft | undefined;
    readonly error: string | undefined;
    /** The item the receipt named, which this capture's Save adds to instead of making a new one. */
    readonly editing?: ItemId | undefined;
  }

  let pendingCapture: PendingCapture | null = null;

  let captureSeq = 0;

  /**
   * The receipt (issue #167, direction D): the selection the capture keys saved at once, which
   * "Write a note on the last capture" opens Quick Capture on while its notice is on the screen,
   * the pointer holding it included: the pill says when it leaves (`receiptEnded`).
   */
  let receipt: {
    readonly id: ItemId;
    /** Which receipt this is: a later one replaces it, and the end of an older one's notice then ends nothing. */
    readonly token: number;
    /** None for a screenshot card the capture keys added. */
    readonly selection: CapturedSelection | null;
    readonly source: ItemContext | null;
    readonly frontId: number | null;
  } | null = null;

  let receiptCount = 0;

  // The second key came before the save it writes on was done: Quick Capture opens on it as it lands.
  let writeAsked = false;

  // The draft an attach, drawing, link or screenshot hid; the next open with no new selection brings it back.
  let captureStash: CaptureStash<
    CapturedSelection,
    ItemContext,
    LinkedWindow
  > | null = null;

  /**
   * The draft of Quick Capture opened on a saved item, put aside for a screenshot, a drawing or files,
   * with the item it adds to. Kept apart from `captureStash`, which may hold another note's draft.
   */
  let editStash: CaptureStash<
    CapturedSelection,
    ItemContext,
    LinkedWindow
  > | null = null;

  let editStashFor: ItemId | undefined;

  /** Where a capture's draft is put aside: its own place when it adds to a saved item. */
  const stashOf = (editing: boolean): typeof editStash =>
    editing ? editStash : captureStash;

  /** Puts a draft aside in its place; the saved-item stash keeps the item it adds to with it. */
  const putAside = (
    editing: ItemId | undefined,
    next: typeof editStash
  ): void => {
    if (editing === undefined) {
      captureStash = next;

      return;
    }

    ({ item: editStashFor, stash: editStash } = putAsideFor(
      { item: editStashFor, stash: editStash },
      next,
      editing
    ));
  };

  // Screenshots and pasted pictures waiting beside a note, in Quick Capture and in the shelf's note field.
  const captureShots = createPendingShots<NativeImage>();
  const shelfShots = createPendingShots<NativeImage>();

  /**
   * A picture waiting in Quick Capture, open in the drawing window: its id, and the window's opening
   * that shows it. A New Drawing from Quick Capture has no picture yet: `fresh` is the capture it
   * was started from and the draft put aside then, which its Save joins.
   */
  let editingShot: {
    readonly id: string;
    readonly seq: number;
    readonly fresh?: {
      readonly asking: PendingCapture;
      readonly draft: PageDraft;
    };
  } | null = null;

  // The copies of waiting pictures dragged out of Quick Capture: another app takes them as files; the shelf refuses them, as Save puts the picture there with its note.
  const captureDrags = createCaptureDrags();

  /** A drop on the shelf of a picture dragged out of Quick Capture: refused, and said why; true when it was one. */
  const refuseCaptureDrag = (paths: readonly string[]): boolean => {
    if (!captureDrags.holds(paths)) {
      return false;
    }

    notify(PICTURE_IN_CAPTURE, "failed");

    return true;
  };

  // Files picked with Attach Files in Quick Capture, by id, waiting to be attached once the note is saved.
  const captureFiles = new Map<
    string,
    { readonly name: string; readonly path: string }
  >();

  /** The files a page names, as main holds them; ones it no longer has are left out. */
  const waitingFiles = (
    ids: readonly string[] | undefined
  ): readonly ComposerFile[] =>
    (ids ?? []).flatMap((id) => {
      const file = captureFiles.get(id);

      return file === undefined ? [] : [{ id, name: file.name }];
    });

  /** The paths of the files a saved note names, which main lets go of now. */
  const takeWaitingFiles = (
    ids: readonly string[] | undefined
  ): readonly string[] =>
    (ids ?? []).flatMap((each) => {
      const file = captureFiles.get(each);

      captureFiles.delete(each);

      return file === undefined ? [] : [file.path];
    });

  /** Attaches the files that waited beside a saved note to its item, and says so if the disk refused them. */
  const attachWaitingFiles = (
    id: ItemId | null,
    paths: readonly string[]
  ): void => {
    if (id === null || paths.length === 0) {
      return;
    }

    void (async () => {
      // oxlint-disable-next-line no-use-before-define -- attaching is made with the shelf's handlers, below.
      const result = await attachedOnDisk(
        await attachments.attachFilesTo(id, paths)
      );

      if (result.message !== null) {
        notify(result.message, "failed");
      }
    })();
  };

  /** The pictures a page names, as main holds them; ones it no longer has are left out. */
  const captureAttachments = (
    ids: readonly string[] | undefined
  ): readonly ComposerAttachment[] =>
    (ids ?? []).flatMap((id) => {
      const waiting = captureShots.get(id);

      return waiting === undefined ? [] : [waiting.attachment];
    });

  /** The linked windows the page still shows, in its order, each with the description typed for it. */
  const keptWindows = (
    linked: readonly LinkedWindow[],
    kept: readonly CaptureWindowChoice[] | undefined
  ): readonly LinkedWindow[] =>
    (kept ?? []).flatMap(({ description, id }) => {
      const found = linked.find(({ window }) => window.id === id);

      return found === undefined
        ? []
        : [{ ...found, window: { ...found.window, description } }];
    });

  const newCaptureView = (
    state: NonNullable<typeof pendingCapture>
  ): CaptureView => ({
    ...captureSections(),
    draft: state.draft,
    error: state.error,
    selection:
      state.selection === null
        ? null
        : { context: state.selection.context, text: state.selection.text },
    seq: state.seq,
    shortcuts: addMenuShortcuts(),
    source: state.source,
    sourceLoading: state.sourceLoading === true ? true : undefined,
    windows: state.windows.map(({ thumbUrl, window }) => ({
      app: window.app,
      description: window.description,
      id: window.id,
      name: windowName(window),
      thumbUrl,
    })),
  });

  /** The view, naming the saved item when "Write a note on the last capture" opened it. */
  const captureViewFor = (
    state: NonNullable<typeof pendingCapture>
  ): CaptureView => {
    const view = newCaptureView(state);

    const edited =
      state.editing === undefined ? undefined : controller.item(state.editing);

    // The section it was saved to is where it stays unless another is picked.
    return edited === undefined
      ? view
      : {
          ...view,
          activeSectionId: edited.sectionId,
          editing: savedTo(edited.sectionId),
        };
  };

  /** Another note's draft put aside, which an open with no new selection brings back. */
  const waitingStash = (
    selection: CapturedSelection | null
  ): typeof editStash => (selection === null ? captureStash : null);

  /** A new selection opens on its own; with none, the stashed draft comes back (and its section with it). */
  const openCapture = (
    selection: CapturedSelection | null,
    error?: string,
    origin: CaptureOrigin = NO_ORIGIN
  ): void => {
    // Nothing new to show: the open capture, with whatever it holds, comes forward instead of an empty one.
    if (
      selection === null &&
      error === undefined &&
      captureWindow.isVisible()
    ) {
      captureWindow.focus();

      return;
    }

    captureSeq += 1;

    // The saved item's draft comes back first; another note's waits behind it.
    const fromEdit = selection === null && editStash !== null;

    const stash = fromEdit ? editStash : waitingStash(selection);

    pendingCapture = {
      draft: stash === null ? undefined : stashedDraft(stash),
      error,
      fromStash: stash !== null,
      frontId: origin.frontId,
      selection: stash?.selection ?? selection,
      seq: captureSeq,
      // A stashed draft keeps where it was written, or that its chip was removed.
      source: stash?.source === undefined ? origin.source : stash.source,
      sourceLoading: stash?.source === undefined && origin.late !== undefined,
      windows: stash?.windows ?? [],
      editing: fromEdit ? editStashFor : undefined,
    };

    captureWindow.show(captureViewFor(pendingCapture));
    e2eLog("captureShown", { line: error });

    if (pendingCapture.sourceLoading === true && origin.late !== undefined) {
      void fillCaptureSource(pendingCapture.seq, origin);
    }
  };

  /**
   * The reads, back late, give the open capture its source: the quick one the app and window, as
   * soon as it is in, then the full one the page or file the quick read left out.
   */
  const fillCaptureSource = async (
    seq: number,
    { early, frontId: openedOn, late: full }: CaptureOrigin
  ): Promise<void> => {
    if (full === undefined) {
      return;
    }

    let frontId = openedOn;

    if (early !== undefined) {
      const quick = await settleWithin(early, LATE_SOURCE_MS, delay);
      const capture = pendingCapture;

      if (capture?.seq !== seq || capture.sourceLoading !== true) {
        return;
      }

      // Unless the full read beat it: that one fills in below.
      if (quick !== null && !quick.own && capture.source === null) {
        frontId = quick.id;
        pendingCapture = {
          ...capture,
          frontId: quick.id,
          selection:
            capture.selection === null
              ? null
              : { ...capture.selection, context: quick.context },
          source: quick.context,
        };
        captureWindow.update(captureViewFor(pendingCapture));
      }
    }

    const late = await settleWithin(full, LATE_SOURCE_MS, delay);
    const capture = pendingCapture;

    // Saved, dismissed or replaced since: the source belongs to a capture that is gone.
    if (capture?.seq !== seq || capture.sourceLoading !== true) {
      return;
    }

    // The window it opened from, as the quick read saw it, now with its page or file.
    const found =
      late !== null && !late.own && (frontId === null || late.id === frontId);

    const source = found ? late.context : capture.source;

    pendingCapture = {
      ...capture,
      frontId: found ? late.id : capture.frontId,
      selection:
        capture.selection === null
          ? null
          : { ...capture.selection, context: source },
      source,
      sourceLoading: false,
    };
    captureWindow.update(captureViewFor(pendingCapture));
  };

  /** Puts the page's draft aside before an action hides it; true when the stash now holds it. */
  const stashDraft = (draft: PageDraft): boolean => {
    if (pendingCapture === null) {
      return false;
    }

    const editing = pendingCapture.editing !== undefined;
    const before = stashOf(editing);

    const next = nextStash(before, {
      attachments: captureAttachments(draft.attachments),
      files: waitingFiles(draft.files),
      draft,
      fromStash: pendingCapture.fromStash,
      selection: pendingCapture.selection,
      source: pendingCapture.source,
      windows: keptWindows(pendingCapture.windows, draft.windows),
    });

    putAside(pendingCapture.editing, next);

    return next !== null && next !== before;
  };

  // Waiting for the open capture's page to hand over its draft (see `stashOpenDraft`).
  // The ask now waiting, numbered: an answer to an earlier one that came late must not release it.
  let draftRequest = 0;

  let draftReply: ((reply: { readonly draft: PageDraft }) => void) | null =
    null;

  /**
   * A new selection is about to replace an open capture that holds a draft: the page hands the draft over and
   * it waits in the stash, behind the selection, for the next empty open. False when the page didn't answer in
   * time: the open capture, with its draft, stays as it is and the selection does not replace it.
   */
  const stashOpenDraft = async (): Promise<boolean> => {
    const open = await askOpenDraft();

    if (open === null) {
      return false;
    }

    if (open !== "none" && open.draft !== null) {
      stashDraft(open.draft);
    }

    return true;
  };

  /**
   * The draft of the capture that shows, as its page holds it now: `draft` null when it holds
   * nothing, "none" when no capture shows, and null when its page doesn't answer in time.
   */
  const askOpenDraft = async (): Promise<
    { readonly draft: PageDraft | null } | "none" | null
  > => {
    if (pendingCapture === null || !captureWindow.isVisible()) {
      return "none";
    }

    if (!captureWindow.hasDraft()) {
      return { draft: null };
    }

    const { seq } = pendingCapture;

    // oxlint-disable-next-line promise/avoid-new -- the answer comes by an IPC event, not a promise.
    const reply = await new Promise<{ readonly draft: PageDraft } | null>(
      (resolve) => {
        const timer = setTimeout(() => {
          resolve(null);
        }, 500);

        draftRequest += 1;
        draftReply = (answer) => {
          clearTimeout(timer);
          resolve(answer);
        };

        sendCaptureCommand?.({ kind: "stashDraft", request: draftRequest });
      }
    );

    draftReply = null;

    return reply === null || pendingCapture?.seq !== seq ? null : reply;
  };

  /**
   * Where a screenshot, drawing or files that arrive for Quick Capture would join it
   * (`joinPlace`): null when the capture that shows doesn't answer, or the note has no room.
   */
  const planJoin = async (pictures: number): Promise<JoinPlace | null> => {
    const open = await askOpenDraft();

    if (open === null) {
      return null;
    }

    const place = joinPlace({
      adding: { pictures },
      captureStash: picturesIn(captureStash),
      editStash: picturesIn(editStash),
      open:
        open === "none"
          ? null
          : { pictures: open.draft?.attachments?.length ?? 0 },
    });

    return place.kind === "full" ? null : place;
  };

  /**
   * What arrived joins the note `planJoin` found: the capture that shows takes it in its fields,
   * else it joins the draft that waits, or starts one where it was taken, and Quick Capture opens on it.
   */
  const applyJoin = (
    place: JoinPlace,
    adding: {
      readonly attachments?: readonly ComposerAttachment[];
      readonly files?: readonly ComposerFile[];
      readonly text?: string;
    },
    fresh: { readonly source: ItemContext | null }
  ): void => {
    if (place.kind === "open") {
      sendCaptureCommand?.({
        attachments: adding.attachments ?? [],
        files: adding.files ?? [],
        kind: "join",
        text: adding.text ?? "",
      });
      captureWindow.focus();

      return;
    }

    if (place.kind === "waiting" && place.editing) {
      putAside(editStashFor, joinedStash(editStash, adding));
    } else if (place.kind === "waiting") {
      captureStash = joinedStash(captureStash, adding);
    } else {
      captureStash = joinedStash(null, { ...adding, source: fresh.source });
    }

    openCapture(null);
  };

  /** A save or dismiss of the capture holding the stash ends it; a stash waiting behind a selection stays. */
  const endCapture = (): void => {
    if (pendingCapture?.fromStash === true) {
      putAside(pendingCapture.editing, null);
    }

    pendingCapture = null;
    // Pictures only a closed capture held are let go; a stash still waiting keeps its own.
    captureShots.retain(
      [
        ...(captureStash?.attachments ?? []),
        ...(editStash?.attachments ?? []),
      ].map((attachment) => attachment.id)
    );

    const named = new Set(
      [...(captureStash?.files ?? []), ...(editStash?.files ?? [])].map(
        (file) => file.id
      )
    );

    for (const id of captureFiles.keys()) {
      if (!named.has(id)) {
        captureFiles.delete(id);
      }
    }
  };

  /** Saves a picture as an entry that holds it, with the note as its words: pasted into Quick Capture, or taken from it. */
  const saveImageItem = async ({
    image,
    note,
    sectionId,
    via,
  }: {
    readonly image: NativeImage;
    readonly note: string | undefined;
    readonly sectionId: SectionId | undefined;
    readonly via: "paste" | "screenshot";
  }): Promise<ItemId | null> => {
    const { height, width } = image.getSize();
    const file = await store.writeAttachment(image.toPNG());

    const id = controller.apply({
      attachments: [
        {
          addedAt: new Date().toISOString(),
          id: AttachmentIdSchema.parse(randomUUID()),
          image: { file, heightPx: height, pixelsPerDip: 1, widthPx: width },
          kind: "image",
          name: via === "paste" ? PASTED_NAME : ENTRY_KIND.screenshot,
          pins: [],
        },
      ],
      context: null,
      sectionId,
      text: note,
      type: "addAttached",
      via,
    });

    if (id !== null) {
      e2eLog("itemAdded", { attachments: 1, itemId: id, via });
    }

    return id;
  };

  const takeScreenshots = screenshotTaker(clipboardSequence);
  let screenshotInFlight = false;

  /** The draft is never lost: it waits in the stash, and comes back now unless a capture is already open. */
  const reopenAfterShot = (
    stash: typeof captureStash,
    message: string
  ): void => {
    if ((stash !== null || message !== "") && !captureWindow.isVisible()) {
      openCapture(null, message === "" ? undefined : message);
    }
  };

  /**
   * Without Screen Recording, macOS's selection tool exits at once and nothing would show why: ask for it first.
   * The notice is a toast, which outlives the capture panel when System Settings takes the focus.
   */
  const refuseWithoutScreenAccess = (): {
    readonly message: string;
    readonly ok: false;
  } | null => {
    if (permissions.granted("screen")) {
      return null;
    }

    permissions.prompt("screen");
    permissions.openPane("screen");

    const message =
      "Screenshots need Screen Recording access. Allow Inset Shelf in System Settings, then reopen the app.";

    toast.send({ title: message, tone: "failed", type: "notified" });

    return { message, ok: false };
  };

  /**
   * Hides Quick Capture and the shelf for the system's selection tool and hands back the picture, or why
   * there is none ("" for a cancel). The shelf comes back if it was open; Quick Capture is left to the caller.
   */
  const shootPicture = async (): Promise<
    | { readonly image: NativeImage; readonly problem: "" }
    | { readonly image: null; readonly problem: string }
  > => {
    screenshotInFlight = true;
    cardsHeldUntil = Number.POSITIVE_INFINITY;

    const shelfWasVisible = shelf.isVisible();

    try {
      // Hidden here, not left to the blur rule, so the two never race.
      pendingCapture = null;
      captureWindow.hide({ returnFocus: false });
      shelf.hide();

      const { png, problem } = await keepUndoubted(
        await takeScreenshots.take(),
        async (doubted) => await confirmSnip(doubted, keyMonitor.nudge)
      );

      const image =
        png === null ? null : nativeImage.createFromBuffer(Buffer.from(png));

      if (shelfWasVisible) {
        try {
          await showShelf();
        } catch (error) {
          logRejected("takeScreenshot", String(error));
        }
      }

      if (image === null || image.isEmpty()) {
        return {
          image: null,
          problem:
            png === null ? problem : "That screenshot could not be saved.",
        };
      }

      return { image, problem: "" };
    } finally {
      screenshotInFlight = false;
      cardsHeldUntil = Date.now() + 3000;
    }
  };

  /** Take Screenshot from the menu bar or its shortcut: the picture goes straight to the shelf. */
  const takeScreenshot = async (): Promise<ActionResult> => {
    if (screenshotInFlight) {
      return { message: "", ok: false };
    }

    const refused = refuseWithoutScreenAccess();

    if (refused !== null) {
      return refused;
    }

    const shelfWasVisible = shelf.isVisible();
    const { image, problem } = await shootPicture();

    if (image === null) {
      if (problem !== "") {
        // Nothing on screen to carry it: the shortcut alone started this.
        toast.send({ title: problem, tone: "failed", type: "notified" });
      }

      return { message: problem, ok: false };
    }

    let saved: ItemId | null = null;

    try {
      saved = await saveImageItem({
        image,
        note: undefined,
        sectionId: undefined,
        via: "screenshot",
      });
    } catch (error) {
      logRejected("takeScreenshot", String(error));
    }

    if (saved === null) {
      const message = "That screenshot could not be saved.";

      toast.send({ title: message, tone: "failed", type: "notified" });

      return { message, ok: false };
    }

    if (shelfWasVisible) {
      controller.focus(saved);
    } else {
      noticeSaved(saved, savedTo());
    }

    return { ok: true };
  };

  /**
   * Take Screenshot in Quick Capture: the draft is put aside while the selection tool runs, and Quick
   * Capture comes back with it and the picture beside the note, so the user can add words, details or more
   * pictures before one Save. A cancel or failure brings the draft back alone.
   */
  const shootIntoCapture = async (draft: PageDraft): Promise<ActionResult> => {
    const asking = pendingCapture;

    if (asking === null) {
      return { message: "This capture is no longer active.", ok: false };
    }

    const waiting = captureAttachments(draft.attachments);

    if (waiting.length >= ATTACHMENTS_MAX) {
      return {
        message: `A note holds at most ${ATTACHMENTS_MAX} pictures.`,
        ok: false,
      };
    }

    const editing = asking.editing !== undefined;
    const stash = stashDraft(draft) ? stashOf(editing) : null;
    const { image, problem } = await shootPicture();

    if (image === null) {
      reopenAfterShot(stash, problem);

      return { message: problem, ok: false };
    }

    const taken = pendingShot(image, "screenshot");

    captureShots.add(taken);
    // Put aside again, now with the picture, in the place it was put aside in, for the item it adds to.
    putAside(
      asking.editing,
      nextStash(stashOf(editing), {
        attachments: [...waiting, taken.attachment],
        files: waitingFiles(draft.files),
        draft,
        fromStash: asking.fromStash,
        selection: asking.selection,
        source: asking.source,
        windows: keptWindows(asking.windows, draft.windows),
      })
    );

    // A capture someone opened meanwhile stays; the picture waits in the stash for the next open.
    if (!captureWindow.isVisible()) {
      openCapture(null);
    }

    return { ok: true };
  };

  /** Take Screenshot in the shelf's note field: the picture waits beside the note in the field. */
  const shootIntoShelf = async (): Promise<ComposerAttachResult> => {
    if (screenshotInFlight) {
      return { message: "", ok: false };
    }

    const refused = refuseWithoutScreenAccess();

    if (refused !== null) {
      return refused;
    }

    // An unsaved note open in Quick Capture is put aside before the snip hides it, and waits in the stash.
    if (!(await stashOpenDraft())) {
      return {
        message: "Quick Capture did not answer. Try the screenshot again.",
        ok: false,
      };
    }

    if (screenshotInFlight) {
      return { message: "", ok: false };
    }

    const { image, problem } = await shootPicture();

    if (image === null) {
      return { message: problem, ok: false };
    }

    const taken = pendingShot(image, "screenshot");

    shelfShots.add(taken);

    return { attachment: taken.attachment, ok: true };
  };

  /**
   * Where a note goes: the section picked for it, made now if it was a new name, else the section
   * new items go to. A new section leaves that default as it was: the pick was for this note only.
   */
  const noteSectionId = (
    section: NoteSection | null | undefined
  ): SectionId => {
    const { doc } = controller.view();

    if (section === null || section === undefined) {
      return doc.activeSectionId;
    }

    if ("sectionId" in section) {
      return resolveSectionId(doc, section.sectionId);
    }

    controller.apply({
      name: section.newSection,
      select: false,
      type: "addSection",
    });

    const after = controller.view().doc;

    return sectionNamed(after, section.newSection)?.id ?? after.activeSectionId;
  };

  /**
   * The section a note's pick names without making one: a new name not made yet reads as the section
   * new items go to. For the card's caption while it is only told or dragged, not saved.
   */
  const pickedSectionId = (
    section: NoteSection | null | undefined
  ): SectionId | undefined => {
    if (section === null || section === undefined) {
      return undefined;
    }

    const { doc } = controller.view();

    return "sectionId" in section
      ? resolveSectionId(doc, section.sectionId)
      : sectionNamed(doc, section.newSection)?.id;
  };

  /** Writes a waiting picture to disk as an attachment, named as main names a pasted picture or a screenshot. */
  const storeShot = async (
    shot: PendingShot<NativeImage>
  ): Promise<Attachment> => {
    const { height, width } = shot.image.getSize();
    const file = await store.writeAttachment(shot.image.toPNG());

    const image = {
      file,
      heightPx: height,
      pixelsPerDip: shotPixelsPerDip(shot),
      widthPx: width,
    };

    const { edit } = shot;

    // Marks drawn on it in Quick Capture stay editable: the picture as taken and the marks are kept beside it, as Annotate keeps them.
    const scene =
      edit === undefined || edit.marks.length === 0
        ? undefined
        : {
            // A drawing has nothing under its marks, as a New Drawing on the shelf.
            base:
              edit.base === null
                ? null
                : {
                    ...image,
                    file: await store.writeAttachment(edit.base.toPNG()),
                  },
            file: await store.writeAttachment(
              new TextEncoder().encode(sceneFileText(edit.marks)),
              "json"
            ),
          };

    // A screenshot saved from Quick Capture is the walkthrough's screenshot task done, as one the preview adds.
    if (shot.via === "screenshot") {
      tutorial.complete(SHELF_TASK_IDS.screenshot);
    }

    const attachment: Attachment = {
      addedAt: new Date().toISOString(),
      id: AttachmentIdSchema.parse(randomUUID()),
      image,
      kind: "image",
      name: {
        drawing: ENTRY_KIND.drawing,
        paste: PASTED_NAME,
        screenshot: ENTRY_KIND.screenshot,
      }[shot.via],
      pins: edit === undefined ? [] : clampPins(edit.pins, image),
    };

    return scene === undefined ? attachment : { ...attachment, scene };
  };

  /**
   * Saves a typed note as one entry: its words with the pictures that waited beside them as its
   * attachments, and the details on it. Null when nothing was added.
   */
  const saveComposed = async ({
    context = null,
    named = "",
    details,
    shots,
    sectionId,
    text,
  }: {
    /** Where the note was written beside: the from-here chip's window, else none. */
    readonly context?: ItemContext | null;
    /** The item's words when nothing was typed, as a page or window name: kept as written, never read for steps. */
    readonly named?: string;
    readonly details: CaptureDetails;
    readonly shots: readonly PendingShot<NativeImage>[];
    readonly sectionId: SectionId | undefined;
    readonly text: string;
  }): Promise<ItemId | null> => {
    // Checklist lines in the note become its Next Steps; with no pictures, the note keeps some words.
    const typed = noteSteps(text.trim(), details, {
      needsWords: shots.length === 0,
    });

    const note = (typed.text === "" ? named : typed.text).slice(0, TEXT_MAX);
    const stored: Attachment[] = [];

    for (const shot of shots.slice(0, ATTACHMENTS_MAX)) {
      // oxlint-disable-next-line no-await-in-loop -- one write at a time, so the pictures keep the order they were taken in.
      stored.push(await storeShot(shot));
    }

    const [first] = shots;

    // With pictures, the entry reads as the first one's kind, as a screenshot card's caption does.
    const id =
      first === undefined
        ? controller.apply({
            context,
            html: null,
            sectionId,
            text: note,
            type: "addText",
            via: "typed",
          })
        : controller.apply({
            attachments: stored,
            context,
            sectionId,
            text: note,
            type: "addAttached",
            via: first.via,
          });

    if (id === null) {
      return null;
    }

    for (const op of detailOps(id, details, randomUUID, typed.steps)) {
      controller.apply(op);
    }

    e2eLog("itemAdded", {
      attachments: stored.length,
      itemId: id,
      via: first?.via ?? "typed",
    });

    return id;
  };

  /** Double Shift over one of Inset's own windows: Quick Capture or the shelf hides, the screenshot card ignores it. True when it was. */
  const tapOverOwnWindow = (): boolean => {
    if (captureWindow.isFocused()) {
      pendingCapture = null;
      captureWindow.hide({ returnFocus: true });

      return true;
    }

    // Inside the shelf, double Shift only hides it: copying would capture Inset's own text.
    if (shelf.isFocused()) {
      shelf.hide();

      return true;
    }

    // The screenshot preview, focused by Keep on Screen, is the capture keys' to add (#170).
    return false;
  };

  /** Quick Capture says why the selection wasn't read: in the page it shows, keeping what it holds, or opening empty. */
  const sayInCapture = (
    said: ReturnType<typeof captureLine>,
    origin?: CaptureOrigin
  ): void => {
    captureLineSaid = said?.line ?? null;

    if (said?.shown === "inPlace") {
      captureWindow.focus();
      sendCaptureCommand?.({ kind: "say", line: said.line });
      e2eLog("captureSaid", { line: said.line });
    } else {
      openCapture(null, said?.line, origin);
    }
  };

  /** A tap that read the selection: an open Quick Capture keeping its draft would still say the last tap's line, as if this one failed too. */
  const takeBackCaptureLine = (): void => {
    if (captureLineSaid !== null) {
      sendCaptureCommand?.({ kind: "unsay", line: captureLineSaid });
      captureLineSaid = null;
    }
  };

  /** "Write a note on the last capture", or null while it has no keys: then the capture keys work as they always did. */
  const writeKey = (): string | null => currentShortcuts().writeOnCapture;

  // A key combination as the second key works only while the receipt shows: registered then, let go after.
  let writeComboHeld: string | null = null;

  const releaseWriteCombo = (): void => {
    if (writeComboHeld !== null) {
      globalShortcut.unregister(writeComboHeld);
      writeComboHeld = null;
    }
  };

  /** The receipt went, or was used: the second key does nothing any more. */
  const endReceipt = (): void => {
    receipt = null;
    keyMonitor.disarmSecondKey();
    releaseWriteCombo();
  };

  /**
   * The receipt beside the pointer, which never takes the keyboard: where the selection went, and
   * the second key, as "⇧ Add note". The key works until it goes.
   */
  const showReceipt = (
    id: ItemId,
    saved: Omit<NonNullable<typeof receipt>, "id" | "token">,
    key: string
  ): void => {
    releaseWriteCombo();

    receiptCount += 1;

    const token = receiptCount;

    // The key works from now, and until the receipt's notice leaves the screen.
    receipt = { ...saved, id, token };

    let keyWorks = loneTapOf(key) !== null;

    if (!keyWorks) {
      try {
        // oxlint-disable-next-line no-use-before-define -- the receipt is shown only once setup is done.
        if (globalShortcut.register(key, onSecondKey)) {
          writeComboHeld = key;
          keyWorks = true;
        }
      } catch {
        // Another app holds the keys: the receipt still says what was saved, and names no key.
      }
    }

    void (async () => {
      const written = await withinWait(
        controller.persisted(controller.snapshot().rev),
        setTimer
      );

      if (receipt?.token !== token) {
        return;
      }

      if (!written.ok) {
        // Not on disk: the shelf marks it and offers Retry; the notice says why, and no key offers to write on it.
        endReceipt();
        toast.send({
          title: written.message,
          tone: "failed",
          type: "notified",
        });

        return;
      }

      // Shown now: the key works on it for as long as the notice stays, held by the pointer or not.
      const notice = {
        item: id,
        ms: RECEIPT_MS,
        receipt: token,
        title: savedTo(controller.item(id)?.sectionId),
        tone: "done",
        type: "notified",
      } as const;

      // The key is named only where it works.
      toast.send(
        keyWorks
          ? { ...notice, hint: receiptHint(bindingText(key, isMac)) }
          : notice
      );
      e2eLog("receiptShown", { itemId: id });
    })();
  };

  /** The second key, while the receipt shows: Quick Capture opens with the keyboard on what it saved. */
  const editSaved = async (): Promise<void> => {
    const saved = receipt;

    endReceipt();
    await writeOnSaved(saved);
  };

  /** Quick Capture opens with the keyboard on a saved item, to add a note, details and pictures to it. */
  const writeOnSaved = async (
    saved: {
      readonly id: ItemId;
      readonly selection: CapturedSelection | null;
      readonly source: ItemContext | null;
      readonly frontId: number | null;
    } | null
  ): Promise<void> => {
    if (saved === null || controller.item(saved.id) === undefined) {
      openCapture(null);

      return;
    }

    // An open draft is never replaced: it waits in the stash, or stays when the page doesn't answer.
    if (!(await stashOpenDraft())) {
      captureWindow.focus();

      return;
    }

    captureSeq += 1;
    pendingCapture = {
      draft: undefined,
      editing: saved.id,
      error: undefined,
      fromStash: false,
      frontId: saved.frontId,
      selection: saved.selection,
      seq: captureSeq,
      source: saved.source,
      windows: [],
    };

    captureWindow.show(captureViewFor(pendingCapture));
    e2eLog("captureShown", { line: undefined });
  };

  /** "Write a note on the last capture" was pressed: on the receipt's item, or on the save still under way. */
  const onSecondKey = (): void => {
    if (receipt === null) {
      writeAsked = true;
    } else {
      void editSaved();
    }
  };

  /**
   * With "Write a note on the last capture" set: the selection saved as Quick Capture's Save would,
   * with its source, and no window opened, beside an open capture if there is one. A save that
   * fails opens Quick Capture on the selection, as without the setting, and says so.
   */
  const saveAtOnce = (
    selection: CapturedSelection,
    origin: CaptureOrigin,
    key: string
  ): void => {
    const sectionId = noteSectionId(null);

    const id = addSelection({
      context: origin.source,
      details: {},
      linked: [],
      sectionId,
      selection,
      text: "",
    });

    if (id === null) {
      keyMonitor.disarmSecondKey();
      void (async () => {
        // An open draft is never replaced: it waits in the stash, or stays when the page doesn't answer.
        if (!(await stashOpenDraft())) {
          captureWindow.focus();

          return;
        }

        openCapture(
          selection,
          "The selection couldn’t be saved at once. Save it here.",
          origin
        );
      })();

      return;
    }

    tutorial.complete(SHELF_TASK_IDS.doubleShift);
    e2eLog("itemAdded", { attachments: 0, itemId: id, via: "selection" });

    if (shelf.isVisible()) {
      controller.focus(id);
    }

    const saved = {
      frontId: origin.frontId,
      selection,
      source: origin.source,
    };

    showReceipt(id, saved, key);

    // Shift ×3 typed faster than the save: the note opens as it lands.
    if (writeAsked) {
      writeAsked = false;
      void editSaved();
    }
  };

  /**
   * With "Write a note on the last capture" set (#170): the capture keys over the screenshot card,
   * which shows alone, add it as Add to Shelf does, with what its note holds, and a receipt.
   */
  const addCardAtOnce = async (key: string): Promise<void> => {
    const seq = screenshotCard.view()?.seq;

    if (seq === undefined) {
      return;
    }

    const context = await shotContext(seq, true);
    const placed = await shotSaves.addToShelf(seq, { context });

    // Not saved: the card stays, says why and offers Retry.
    if (placed === null) {
      keyMonitor.disarmSecondKey();

      return;
    }

    if (shelf.isVisible()) {
      controller.focus(placed.item, { keepDetails: true });
    }

    showReceipt(
      placed.item,
      { frontId: null, selection: null, source: context },
      key
    );

    if (writeAsked) {
      writeAsked = false;
      void editSaved();
    }
  };

  const onDoubleTap = async (): Promise<void> => {
    e2eLog("doubleTap");

    if (capturingSelection || tapOverOwnWindow()) {
      keyMonitor.disarmSecondKey();

      return;
    }

    const cardKey = writeKey();

    // The card showing alone (#170): the capture keys add it, and the second key writes on it.
    if (
      cardKey !== null &&
      screenshotCard.isVisible() &&
      shotSaves.shot() !== null
    ) {
      await addCardAtOnce(cardKey);

      return;
    }

    if (!selectionCapture) {
      keyMonitor.disarmSecondKey();
      openCapture(null);

      return;
    }

    capturingSelection = true;

    try {
      const capture = captureSelection({
        copy: keyMonitor.copy,
        content: clipboardContent,
        dataless: datalessClipboard,
        front: frontWindowId,
        unchanged: stillHolds,
        holds: holdsAgainIn,
        readSelection,
        snapshot: snapshotClipboard,
        now: () => performance.now(),
        readable: readableClipboard,
        same: sameClipboard,
        turn: gate.selectionTurn,
        wait: delay,
      });

      const copiedFrom = async (): Promise<string | null> => {
        try {
          const copied = await capture;

          return copied.kind === "text" ? copied.source : null;
        } catch {
          return null;
        }
      };

      // Sampled alongside the copy, while the app with the selection is in front.
      const front = frontWindow({
        chatLookups: settings.current().chatLookups,
        copiedFrom: copiedFrom(),
        page: true,
      });

      // The quick read (no Apple Event), which Quick Capture opens by when the full one is slow.
      const quickFront = frontWindow({ address: false });

      const result = await capture;

      e2eLog("selection", selectionEvent(result));

      /** The window in front, kept as the note's source with or without a selection. */
      const origin = async (): Promise<CaptureOrigin> => {
        // Quick Capture waits on no read: it opens with whatever is in by now (the copy took its moment), and the rest fills in.
        const ready = await settleWithin(front, 0, delay);

        if (ready !== null) {
          return { frontId: ready.id, source: ready.context };
        }

        const read = await settleWithin(quickFront, 0, delay);

        return {
          early: read === null ? quickFront : undefined,
          frontId: read?.id ?? null,
          late: front,
          source: read?.context ?? null,
        };
      };

      /** Where a note saved at once came from: nothing shows to fill in later, so the full read gets its moment. */
      const settledOrigin = async (): Promise<CaptureOrigin> => {
        const read =
          (await settleWithin(front, SOURCE_READ_MS, delay)) ??
          (await settleWithin(quickFront, SOURCE_READ_MS, delay));

        return { frontId: read?.id ?? null, source: read?.context ?? null };
      };

      const problem = selectionProblem(result);

      // A toast or notice, as the shelf is usually hidden; no banner to go stale in it.
      const toldByNotice =
        result.kind === "concealed" ||
        result.kind === "unverified" ||
        result.kind === "moved";

      const ownBanner = toldByNotice
        ? null
        : selectionBanner(result, shelf.isVisible());

      controller.setStatus({
        problem: bannerAfter(
          ownBanner,
          controller.view().status.problem,
          selectionBannerSet
        ),
      });
      selectionBannerSet = ownBanner;

      if (toldByNotice) {
        if (problem !== null) {
          notify(problem, "failed");
        }

        return;
      }

      /** With the shelf hidden its banner is out of sight, so the warning goes to the user as a notice, sent last so it stays showing. */
      const warn = (shown: AddedNotice | null): void => {
        const warning = warningToUser(result, shelf.isVisible(), shown);

        if (warning !== null) {
          notify(warning.message, warning.tone);
        }
      };

      if (selectionUnread(result)) {
        // Never a dead shortcut: Quick Capture says the selection wasn't read, opening empty or keeping what it holds.
        const said = captureLine(result, captureWindow.isVisible());

        sayInCapture(said, await origin());

        return;
      }

      if (result.kind === "superseded") {
        return;
      }

      takeBackCaptureLine();

      if (result.kind === "none") {
        // Nothing was copied, yet the clipboard may not be back: said now, as Quick Capture opens over a hidden shelf.
        warn(null);
        // Nothing selected: the note still keeps the page or window it was written beside.
        openCapture(null, undefined, await origin());

        return;
      }

      if (result.kind === "files") {
        warn(await saveSelectedFiles(result.paths));

        return;
      }

      // Quick Capture saves it later: with the shelf hidden, a clipboard problem is told now, not left in the banner.
      warn(null);

      const key = writeKey();

      // "Write a note on the last capture" set (#167, direction D): saved at once, with a receipt that leaves the keyboard alone.
      if (key !== null) {
        const saved = await settledOrigin();

        saveAtOnce(
          { context: saved.source, html: result.html, text: result.text },
          saved,
          key
        );

        return;
      }

      const tapOrigin = await origin();

      if (!(await stashOpenDraft())) {
        // The open capture keeps its draft; it comes forward instead of being replaced.
        captureWindow.focus();

        return;
      }

      openCapture(
        {
          context: tapOrigin.source,
          html: result.html,
          text: result.text,
        },
        undefined,
        tapOrigin
      );
    } finally {
      capturingSelection = false;

      // Nothing saved at once: the second key has nothing to write on.
      if (receipt === null) {
        keyMonitor.disarmSecondKey();
      }
    }
  };

  /** The second key, as the key monitor watches for it: a single tap of a modifier; a combination is registered with the receipt. */
  const syncSecondKey = (): void => {
    const key = writeKey();

    keyMonitor.setSecondKey(key === null ? null : loneTapOf(key), onSecondKey);
  };

  /**
   * The global shortcuts: Show or hide the shelf, and Save the selection,
   * which is Double Shift unless the user chose other keys. A key
   * combination fires while its keys are down, so the copy waits for them.
   */
  const globalKeys = createGlobalShortcuts(
    {
      register: (accelerator, run) => {
        try {
          return globalShortcut.register(accelerator, run);
        } catch {
          return false;
        }
      },
      setTaps: keyMonitor.setTaps,
      unregister: (accelerator) => {
        globalShortcut.unregister(accelerator);
      },
    },
    {
      captureSelection: (fired) => {
        e2eLog("captureKeys");

        // A new capture: the last one's receipt is over, so a fast second key writes on this capture, once it lands.
        endReceipt();
        writeAsked = false;
        keyMonitor.armSecondKey();

        // oxlint-disable-next-line no-use-before-define -- setup is made with the onboarding, below.
        if (setup.catchCapture(fired)) {
          // Setup holds capture back until the first-run flow is over, and while practicing.
          keyMonitor.disarmSecondKey();

          return;
        }

        // Pressing the user's own capture keys is the first task, whether or not anything is selected.
        tutorial.complete(SHELF_TASK_IDS.doubleShift);

        void (async () => {
          await keyMonitor.released(1000);
          await onDoubleTap();
        })();
      },
      toggleShelf: () => {
        e2eLog("toggleKeys");

        // oxlint-disable-next-line no-use-before-define -- setup is made with the onboarding, below.
        if (setup.catchShelf()) {
          // Practice on setup's shortcuts page: the shelf stays as it is.
          return;
        }

        // Over Quick Capture the key opens the shelf with the draft, which only the page has.
        if (captureWindow.isFocused()) {
          sendCaptureCommand?.({ kind: "openShelf" });

          return;
        }

        void toggleShelf();
      },
    }
  );

  globalKeyState.unavailable = globalKeys.unavailable;

  globalKeys.apply(currentShortcuts());
  syncSecondKey();

  const shortcutsView = (): ShortcutsView => ({
    keys: currentShortcuts(),
    unavailable: globalKeys.unavailable(),
  });

  // Set once the menu and the shelf's IPC server exist: they show the keys too.
  let shortcutsChanged = (): void => {
    refreshTray();
  };

  // Recording in Keyboard Shortcuts ends with the window: the global keys come back.
  shelf.dialogParent.on("blur", () => {
    if (globalKeys.paused()) {
      globalKeys.pause(false);
      shortcutsChanged();
    }
  });

  /**
   * Keeps a change from Keyboard Shortcuts: saved, then every menu, the
   * tray and the global keys take it. A new global key combination is
   * tried first, since another app may hold it.
   */
  const saveShortcuts = async (
    change: ShortcutChange
  ): Promise<ActionResult> => {
    if (!change.ok) {
      return { message: change.message, ok: false };
    }

    const before = currentShortcuts();

    // Write a note on the last capture is a global key while its receipt shows: another app mustn't hold it either.
    const taken = [...GLOBAL_SHORTCUT_IDS, "writeOnCapture" as const]
      .flatMap((id) => {
        const keys = change.keys[id];

        return keys !== null &&
          keys !== before[id] &&
          tapOf(keys) === null &&
          loneTapOf(keys) === null &&
          !globalKeys.available(keys)
          ? [keys]
          : [];
      })
      .at(0);

    if (taken !== undefined) {
      return {
        message: `Another app already uses ${bindingText(taken, isMac)}. Choose other keys.`,
        ok: false,
      };
    }

    try {
      await settings.update({ shortcuts: change.overrides });
    } catch (error) {
      // The store keeps the change for this run.
      console.warn(`Shortcuts not saved: ${errorMessage(error)}`);
    }

    globalKeys.apply(currentShortcuts());
    syncSecondKey();
    // The example items name the keys: they follow a change.
    rewordShelfExamples(isMac, before, currentShortcuts(), {
      edit: (id, text) => {
        controller.apply({ id, text, type: "editText" });
      },
      text: (id) => {
        const item = controller.item(id);

        return item === undefined ? undefined : itemText(item);
      },
    });
    shortcutsChanged();
    e2eLog("shortcutsChanged", { keys: currentShortcuts() });

    return { ok: true };
  };

  // Context recall: the front window, read after a click or shortcut settles, and a pill when open items came from it.
  const recall = createContextRecall({
    // Any Inset window showing, the pill included, or a capture running.
    busy: () =>
      capturingSelection ||
      BrowserWindow.getAllWindows().some((window) => window.isVisible()),
    doc: () => controller.view().doc,
    // Without Screen Recording or Accessibility nothing in front can be read.
    enabled: () =>
      settings.current().recall &&
      (process.platform !== "darwin" ||
        systemPreferences.getMediaAccessStatus("screen") === "granted" ||
        systemPreferences.isTrustedAccessibilityClient(false)),
    idleSeconds: () => powerMonitor.getSystemIdleTime(),
    now: () => Date.now(),
    probe: async (address) =>
      await probeFront(address, settings.current().chatLookups),
    setTimer,
    show: ({ source, ...recalled }) => {
      const before = toast.view()?.seq;

      toast.send({ ...recalled, type: "recalled" });

      if (toast.view()?.seq !== before) {
        recalledFrom = source;
        e2eLog("recallShown", { count: recalled.ids.length });
      }
    },
  });

  keyMonitor.onActivity((kind) => {
    // Typing hides a recall pill.
    if (kind !== "pointer") {
      toast.send({ type: "keyDown" });
    }

    recall.activity(kind);
    shelfHere.activity(kind);
  });
  recall.sync();

  let keysRunning = false;
  // The monitor was started and didn't run: the native hook failed.
  let keysFailed = false;

  // Set once the onboarding's IPC server exists: the poll below starts the keys before it does.
  let showSetup: () => void = ignore;

  /** Double Shift starts once Accessibility is granted. */
  const startKeys = (): void => {
    if (keysRunning || !permissions.granted("accessibility")) {
      return;
    }

    keysRunning = keyMonitor.start();
    keysFailed = !keysRunning;
    controller.setStatus({ keys: keyPermission(keysRunning, true) });

    if (keysRunning) {
      e2eLog("keysReady");
      // The capture keys page can offer practice now.
      showSetup();
    }
  };

  /** A picture pasted or dropped in without a file (copied from a page) becomes an entry that holds it. */
  const pasteImage = async (bytes: Uint8Array): Promise<void> => {
    const image = nativeImage.createFromBuffer(Buffer.from(bytes));

    if (image.isEmpty()) {
      await noticeAdded(0, 1, [
        "The pasted data is not an image Inset can read.",
      ]);

      return;
    }

    const { height, width } = image.getSize();

    const written = await reportSaveError(async () => ({
      file: await store.writeAttachment(image.toPNG()),
      ok: true as const,
    }));

    if (!written.ok) {
      notify(written.message, "failed");

      return;
    }

    const id = controller.apply({
      attachments: [
        {
          addedAt: new Date().toISOString(),
          id: AttachmentIdSchema.parse(randomUUID()),
          image: {
            file: written.file,
            heightPx: height,
            pixelsPerDip: 1,
            widthPx: width,
          },
          kind: "image",
          name: PASTED_NAME,
          pins: [],
        },
      ],
      context: null,
      type: "addAttached",
      via: "paste",
    });

    if (id !== null) {
      e2eLog("itemAdded", { attachments: 1, itemId: id, via: "paste" });
      controller.focus(id);
    }

    await noticeAdded(id === null ? 0 : 1, 1, [], "picture");
  };

  /** True when files were chosen, false on a cancel. The added files' notice says how it went. */
  /** Attach Files' dialog: the files picked, or none when it was cancelled. */
  const chooseFiles = async (): Promise<readonly string[]> => {
    const openOptions: OpenDialogOptions = {
      properties: ["openFile", "multiSelections"],
      title: "Attach Files",
    };

    const picked = await (shelf.isVisible()
      ? dialog.showOpenDialog(shelf.dialogParent, openOptions)
      : dialog.showOpenDialog(openOptions));

    return picked.canceled ? [] : picked.filePaths;
  };

  const pickFiles = async (): Promise<boolean> => {
    const paths = await chooseFiles();

    if (paths.length === 0) {
      return false;
    }

    await addFiles(paths);

    return true;
  };

  /** A named copy of an item's attachment, staged under the item so deleting the item clears it: a file as itself, a picture as a PNG with its pins drawn in, and that picture small, to drag. */
  const stageAttachment = (
    id: ItemId,
    attachment: Attachment
  ): { readonly file: string; readonly icon: NativeImage | null } | null => {
    const folder = path.join(id, attachment.id);
    const name = attachedFileName(attachment, staging.room(folder));

    if (attachment.kind === "file") {
      const stored = store.attachmentPath(attachment.file.stored);

      return stored === null
        ? null
        : { file: staging.copy(folder, name, stored), icon: null };
    }

    const file = store.attachmentPath(attachment.image.file);
    const exported = file === null ? null : exportImage(attachment, file);

    return exported === null
      ? null
      : {
          file: staging.write(folder, name, exported.png),
          icon: exported.image.resize({ width: 128 }),
        };
  };

  const copies = createCopyCommands({
    exportImage: (picture, longSideMax) => {
      const file = store.attachmentPath(picture.image.file);

      const exported =
        file === null ? null : exportImage(picture, file, longSideMax);

      return exported === null
        ? null
        : { png: exported.png, widthPx: exported.image.getSize().width };
    },
    gate,
    home,
    mac: isMac,
    onCopied: (ids, kind) => {
      tutorial.complete(SHELF_TASK_IDS.checkOrCopy);

      // Checked off as the items are now: one checked off while the copy waited stays checked. Archived items stay untouched.
      const completed: ItemId[] = [];

      if (settings.current().markDoneOnCopy) {
        for (const id of ids) {
          const item = controller.item(id);

          if (item !== undefined && !isArchived(item) && !item.done) {
            controller.apply({ id, type: "toggleDone" });
            completed.push(id);
          }
        }
      }

      const [firstId] = ids;

      const first =
        kind === "list" || firstId === undefined
          ? undefined
          : controller.item(firstId);

      e2eLog(
        "copied",
        first === undefined
          ? { kind: "list" }
          : {
              attachments: first.attachments.length,
              itemId: first.id,
              via: first.via,
            }
      );

      return completed;
    },
    staging: {
      open: clipboardStaging.open,
      room: clipboardStaging.room,
      settle: clipboardStaging.settle,
      stage: async (folder, attachment, name) => {
        if (attachment.kind === "file") {
          const stored = store.attachmentPath(attachment.file.stored);

          return stored === null
            ? null
            : await clipboardStaging.copy(folder, name, stored);
        }

        const file = store.attachmentPath(attachment.image.file);
        const exported = file === null ? null : exportImage(attachment, file);

        return exported === null
          ? null
          : await clipboardStaging.write(folder, name, exported.png);
      },
    },
  });

  // The window-link picker: New Window Link… makes a note, Link Window… adds to an item.
  const picker = createPickerWindow({
    // Back to Quick Capture when the picker linked windows for it, else to the shelf.
    handOff: () => {
      if (pickerCapture !== null && pendingCapture?.seq === pickerCapture) {
        captureWindow.focus();

        return captureWindow.isVisible();
      }

      return focusShelf();
    },
    preload: preloadPath("picker"),
    url: pageUrl("picker"),
  });

  const linker = createWindowLinker({
    now: () => new Date(),
    ownSourceIds: () =>
      new Set(
        BrowserWindow.getAllWindows().map((window) => window.getMediaSourceId())
      ),
    writeAttachment: store.writeAttachment,
  });

  pickerVisible = () => picker.isVisible();

  let pickerTarget: ItemId | null = null;

  // The window in front when Quick Capture opened, listed first and picked to start with.
  let pickerFront: number | null = null;

  let pickerView: PickerView = {
    linking: false,
    seq: 0,
    state: { kind: "loading" },
    target: { kind: "new" },
  };

  // Set once the picker's IPC server exists.
  let showPickerView: ((view: PickerView) => void) | null = null;

  const setPickerView = (patch: Partial<PickerView>): void => {
    pickerView = { ...pickerView, ...patch };
    showPickerView?.(pickerView);
  };

  const listWindows = async (): Promise<void> => {
    const { seq } = pickerView;

    if (!permissions.granted("screen")) {
      setPickerView({ state: { kind: "permission" } });

      return;
    }

    setPickerView({ state: { kind: "loading" } });

    try {
      const candidates = await linker.list(pickerFront);

      // A newer opening started over meanwhile.
      if (pickerView.seq === seq) {
        setPickerView({ state: { candidates, kind: "ready" } });
      }
    } catch (error) {
      setPickerView({
        state: {
          kind: "failed",
          message: `The open windows couldn’t be listed: ${errorMessage(error)}`,
        },
      });
    }
  };

  /** `capture`: Link Window… in Quick Capture, whose page (by seq) the windows join. */
  const openPicker = (
    target: ItemId | null,
    capture?: { readonly seq: number; readonly frontId: number | null }
  ): void => {
    const item = target === null ? undefined : controller.item(target);

    pickerTarget = item === undefined ? null : item.id;
    pickerCapture = capture?.seq ?? null;
    pickerFront = capture?.frontId ?? null;

    let pickerFor: PickerView["target"] = { kind: "new" };

    if (capture !== undefined) {
      pickerFor = { kind: "capture" };
    } else if (item !== undefined) {
      pickerFor = { kind: "item", label: excerpt(itemText(item)) };
    }

    setPickerView({
      linking: false,
      seq: pickerView.seq + 1,
      state: { kind: "loading" },
      target: pickerFor,
    });
    picker.open();
    void listWindows();
  };

  /**
   * A linked window's page or file, read after the link was shown: it goes to the open capture that holds the
   * window and to any item that has it by now, never over one already kept.
   */
  const followOrigin = async ({
    origin,
    window,
  }: CapturedLink): Promise<void> => {
    const { document, url } = await origin;

    if (document === null && url === null) {
      return;
    }

    const capture = pendingCapture;

    if (
      capture?.windows.some((each) => each.window.id === window.id) === true
    ) {
      pendingCapture = {
        ...capture,
        windows: capture.windows.map((each) =>
          each.window.id === window.id
            ? {
                ...each,
                window: {
                  ...each.window,
                  document: each.window.document ?? document,
                  url: each.window.url ?? url,
                },
              }
            : each
        ),
      };
    }

    for (const item of controller.snapshot().doc.items) {
      if (item.windows.some((each) => each.id === window.id)) {
        controller.apply({
          document,
          id: item.id,
          type: "setWindowOrigin",
          url,
          windowId: window.id,
        });
      }
    }
  };

  const followOrigins = (links: readonly CapturedLink[]): void => {
    for (const link of links) {
      void followOrigin(link);
    }
  };

  const chooseWindows = async (
    ids: readonly string[]
  ): Promise<ActionResult> => {
    setPickerView({ linking: true });

    // What this Link is for, as the picker was opened: a Cancel or a newer opening meanwhile leaves the result unused.
    const opening = pickerView.seq;
    const forCapture = pickerCapture;
    const forItem = pickerTarget;

    try {
      const captured = await linker.capture(ids);
      const windows = captured.map(({ window }) => window);

      followOrigins(captured);

      if (pickerView.seq !== opening || !picker.isVisible()) {
        return { message: "", ok: false };
      }

      if (windows.length === 0) {
        setPickerView({ linking: false });

        return {
          message: "Those windows are gone. Refresh the list and pick again.",
          ok: false,
        };
      }

      const target = forItem === null ? undefined : controller.item(forItem);

      if (forCapture !== null) {
        const capture = pendingCapture;

        if (capture?.seq !== forCapture) {
          picker.close();

          return {
            message: "Quick Capture closed meanwhile.",
            ok: false,
          };
        }

        // Each with the picker's own picture of it, for the row under the note.
        const thumbs = new Map(
          pickerView.state.kind === "ready"
            ? pickerView.state.candidates.map((each) => [each.id, each.thumb])
            : []
        );

        const room = WINDOWS_MAX - capture.windows.length;

        if (captured.length > room) {
          setPickerView({ linking: false });

          return {
            message:
              room <= 0
                ? `A note links at most ${WINDOWS_MAX} windows.`
                : `A note links at most ${WINDOWS_MAX} windows: pick ${room} or fewer.`,
            ok: false,
          };
        }

        pendingCapture = {
          ...capture,
          windows: [
            ...capture.windows,
            ...captured.map(({ candidate, window }) => ({
              thumbUrl: thumbs.get(candidate) ?? "",
              window,
            })),
          ],
        };
        captureWindow.update(captureViewFor(pendingCapture));
        picker.close();
        tutorial.complete(SHELF_TASK_IDS.windowLink);

        return { ok: true };
      }

      picker.close();

      if (target === undefined) {
        const id = controller.apply({
          context: null,
          html: null,
          text: linkText(windows),
          type: "addText",
          via: "typed",
          windows: [...windows],
        });

        await showShelf();

        if (id !== null) {
          e2eLog("itemAdded", {
            attachments: 0,
            itemId: id,
            via: "windowLink",
          });
          controller.focus(id, { edit: true });
        }
      } else {
        controller.apply({
          id: target.id,
          type: "attachWindows",
          windows: [...windows],
        });
        notify(
          windows.length === 1
            ? "Linked 1 window"
            : `Linked ${windows.length} windows`
        );
      }

      tutorial.complete(SHELF_TASK_IDS.windowLink);

      return { ok: true };
    } catch (error) {
      // A newer opening's Link may be running: only this opening's picker is told.
      if (pickerView.seq !== opening || !picker.isVisible()) {
        return { message: "", ok: false };
      }

      setPickerView({ linking: false });

      return {
        message: `The windows couldn’t be linked: ${errorMessage(error)}`,
        ok: false,
      };
    }
  };

  const pickerServer = serveContract(
    pickerContract,
    {
      cancel: () => {
        picker.close();
      },
      choose: chooseWindows,
      getTutorial: () => tutorial.view("picker"),
      getView: () => pickerView,
      setUpScreenRecording: () => {
        picker.close();
        // oxlint-disable-next-line no-use-before-define -- the onboarding is made once the quit path it reopens through exists.
        onboarding.open("screen");
      },
      refresh: () => {
        void listWindows();
      },
      tutorial: (action) => {
        tutorial.act("picker", action);
      },
    },
    {
      appOrigin: appOrigin(),
      ipc: ipcMain,
      onRejected: logRejected,
      target: () => picker.webContents,
    }
  );

  showPickerView = (view) => {
    pickerServer.emit("view", view);
  };

  /** Window › Float on Top; the menu bar and the shelf's ⋯ show the status. */
  const setFloatOnTop = (on: boolean): void => {
    shelf.setFloatOnTop(on);
    controller.setStatus({ floatOnTop: on });
  };

  /** Snap Back Beside Window: the shelf the user dragged docks beside the last window in front of it, other than Inset's own. */
  const snapBack = (): void => {
    shelf.snapBack(lastTarget);
  };

  // The shelf's ⋯ and the Window menu offer Snap Back Beside Window once it is dragged; the next launch opens it there too.
  shelf.onHeldChanged((place) => {
    if (controller.view().status.heldInPlace !== (place !== null)) {
      controller.setStatus({ heldInPlace: place !== null });
    }

    shelfPlace.save(place).catch(ignore);
  });

  /**
   * Shows the shelf with the saved image, where it is when it shows already;
   * when Copy and Save could not copy, it says why there, and nothing for a
   * copy a newer one took the place of. `saving`: a new drawing copied before
   * it reached the disk, which says so if it never does.
   */
  const showSaved = async (
    copied: CopyResult | null,
    saving: Promise<WriteResult> | null = null
  ): Promise<void> => {
    if (!focusShelf()) {
      await showShelf();
    }

    if (copied !== null && !copied.ok) {
      if (!("superseded" in copied)) {
        notify(copied.message, "failed");
      }

      return;
    }

    const saved = await saving;

    if (saved !== null && !saved.ok) {
      notify(`Copied, but not saved to disk. ${saved.message}`, "failed");
    }
  };

  const drawingSaves = createDrawingSaves({
    added: (id, via) => {
      e2eLog("itemAdded", { attachments: 1, itemId: id, via });
    },
    clearStaging: (id) => {
      staging.clear(id);
    },
    close: () => {
      drawing.close();
    },
    controller,
    copies,
    decode: (png) => {
      const image = nativeImage.createFromBuffer(Buffer.from(png));

      if (image.isEmpty()) {
        return null;
      }

      const { height, width } = image.getSize();

      return { heightPx: height, png: image.toPNG(), widthPx: width };
    },
    ended: () => {
      drawing.saveEnded();
    },
    focus: (id) => {
      controller.focus(id);
    },
    // The shelf hidden, Save shows it at the item as after any Annotate.
    shotSaved: (id) => {
      if (shelf.isVisible()) {
        shotLanded("shelf", id);
      } else {
        controller.focus(id);
      }
    },
    // Nothing shows the shelf then: as after Add to Shelf, the notice is the native one while it is hidden.
    shotClosed: (id) => {
      shotLanded("shelf", id);
    },
    readFile: async (file) => {
      try {
        return new Uint8Array(await readFile(file));
      } catch {
        return null;
      }
    },
    show: (copied, saving) => {
      void showSaved(copied, saving);
    },
    checkedOff: (ids) => {
      emitCheckedOff(ids);
    },
    store,
    // A new drawing attached to an item.
    newAttachmentId: () => AttachmentIdSchema.parse(randomUUID()),
    notify: (message) => {
      notify(message);
    },
    now: () => new Date(),
  });

  /**
   * Quitting and the update restart wait here for the page, the drawing
   * window and the disk. Changes they still don't hold keep the app open
   * and the shelf asks what to do, or main does when the page can't.
   */
  const quitHold = createQuitHold({
    ask: async (question) => {
      const text = nativeDialog(question, PRODUCT_NAME);

      if (isMac) {
        app.focus({ steal: true });
      }

      const { response } = await dialog.showMessageBox({
        buttons: [...text.buttons],
        cancelId: 2,
        defaultId: 0,
        detail: text.detail,
        message: text.message,
        noLink: true,
        type: "warning",
      });

      return NATIVE_ANSWERS[response] ?? "cancel";
    },
    // The shelf's place goes to disk before the quit too, so a Snap Back just chosen holds on the next launch.
    flush: async () => {
      await shelfPlace.settled();

      return await controller.flush();
    },
    pageDrafts: pageSettle.drafts,
    prompt: (quitPrompt) => {
      controller.setStatus({ quitPrompt });
      // Above the drawing window, which floats over the shelf.
      shelf.raiseForPrompt(quitPrompt !== null);

      if (quitPrompt === null) {
        return;
      }

      // From the notification area, the window in front is a part of the taskbar.
      if (shelf.isVisible()) {
        shelf.focus();
      } else {
        // The held update waits for a normal opening, not the quit prompt.
        void showShelf({ dock: isMac, offerUpdate: false });
      }
    },
    quitting: (busy) => {
      drawing.setQuitting(busy);
      updateRestChanged();

      // Only a cancelled quit goes back to idle: a reopen it carried is no longer armed.
      if (!busy) {
        onQuitCancelled();
      }
    },
    saveDrawing: async (stop) => {
      const saved = drawing.whenSaved();

      drawingSaves.forQuit(stop);
      askDrawingToSave();
      await saved;
    },
    settlePage: pageSettle.request,
    setTimer,
    state: () => {
      const { status } = controller.view();
      const marks = drawingSaves.state();

      return {
        drawing: drawingMarks(drawing.isDirty(), marks.onShelf),
        drawingError: currentShotEdit() === null ? marks.error : shotQuitError,
        readOnly: status.readOnly,
        saveError: status.saveError,
        unsaved: controller.unsaved(),
      };
    },
  });

  // A crash, reload or navigation of the shelf page: its settle gets no answer, and a prompt it showed is asked in main's dialog.
  followPage(shelf.webContents, () => {
    pageSettle.reset();
    quitHold.pageEnded();
  });

  /**
   * A second app.quit() after a held-back quit closes the windows but does
   * not end the app on macOS when the quit came from the Quit menu item, so
   * the app exits itself.
   */
  const exitNow = (): void => {
    keyMonitor.stop();
    screenshots.stop();
    clipboardSequence.stop();
    staging.clear();
    opened.clear();
    // oxlint-disable-next-line no-use-before-define -- the app quits only after the card's drags are wired.
    shotDrop.sweep();

    // oxlint-disable-next-line no-use-before-define -- the app quits only after Quick Capture's drags are wired.
    for (const file of captureDrags.files()) {
      shotStaging.remove(file);
    }

    globalShortcut.unregisterAll();
    app.exit(0);
  };

  // The first-run onboarding: the permission kit (src/main/permissions/) wired to Inset Shelf's window, quit path and poll.
  const onboardingWindow = createOnboardingWindow({
    preload: preloadPath("onboarding"),
    url: pageUrl("onboarding"),
  });

  const appTile = createAppTile({
    bundlePath: appBundlePath(app.getPath("exe"), { packaged: app.isPackaged }),
    loadIcon: async (bundle) =>
      await app.getFileIcon(bundle, { size: "normal" }),
    startDrag: ({ file, icon }) => {
      onboardingWindow.webContents.startDrag({ file, icon });
    },
  });

  // Set once the onboarding's IPC server exists.
  let showOnboardingView: (view: OnboardingView) => void = ignore;

  const loginItem = createLoginItem(app, process.platform);

  // Setup's own choices. Open at Login is one login item with Settings, and both windows show each change.
  const setup = createShelfSetup({
    captureKeys: () => currentShortcuts().captureSelection,
    shortcutsKeys: () => currentShortcuts().shortcuts,
    keyMonitor: () => {
      if (keysRunning) {
        return "running";
      }

      return keysFailed ? "failed" : "waiting";
    },
    loginItem,
    onCaptureKeysPage: () => {
      // oxlint-disable-next-line no-use-before-define -- the onboarding is made below.
      if (!onboardingWindow.isFocused() || !onboarding.isOpen()) {
        return false;
      }

      // oxlint-disable-next-line no-use-before-define -- the onboarding is made below.
      const { step } = onboarding.view();

      return step.kind === "app" && step.id === CAPTURE_KEYS_STEP;
    },
    onLeave: onboardingWindow.onLeave,
    onChange: () => {
      // oxlint-disable-next-line no-use-before-define -- the windows' servers are made below.
      onboardingServer.emit("setup", setup.view());
      // oxlint-disable-next-line no-use-before-define -- the windows' servers are made below.
      settingsServer.emit("view", settingsView());
    },
    registered: () => !globalKeys.unavailable().includes("captureSelection"),
    saveCaptureKeys: async (keys) =>
      await saveShortcuts(
        changeShortcut(
          settings.current().shortcuts,
          "captureSelection",
          keys,
          isMac
        )
      ),
    mac: isMac,
    overrides: () => settings.current().shortcuts,
    saveShortcuts,
    saveSettings: (change) => {
      // oxlint-disable-next-line no-use-before-define -- Settings' own save is made with its window, below.
      changeSettings(change);
    },
    // oxlint-disable-next-line no-use-before-define -- the onboarding is made below.
    settled: () => onboarding.settled(),
    settings: () => settings.current(),
    shelfKeys: () => currentShortcuts().toggleShelf,
    shelfRegistered: () => !globalKeys.unavailable().includes("toggleShelf"),
  });

  const onboarding = createOnboarding({
    appName: PRODUCT_NAME,
    appSteps: SHELF_STEPS,
    checks: permissions,
    mac: isMac,
    handOff: SHELF_HANDOFF,
    onClosed: (how) => {
      // Done hands over to the shelf; the first run's Not now brings it up too, as it opened in its place.
      if (how !== "skipped" || !shelf.isVisible()) {
        void showShelf();
      }
    },
    onEnded: () => {
      // oxlint-disable-next-line no-use-before-define -- it reads whether the onboarding is over.
      startScreenshots();
    },
    onView: (view) => {
      setup.pageShown(view.step);
      showOnboardingView(view);
    },
    osMajor: macVersion,
    // Windows gets setup too, with nothing to allow.
    outsideMac: true,
    permissions: SHELF_PERMISSIONS,
    pollFast: (on) => {
      // oxlint-disable-next-line no-use-before-define -- the poll reads the onboarding in turn.
      accessibilityPoll.setFast(on);
    },
    // The reopen goes through the normal quit: it relaunches only if the quit really ends the app.
    quit: (atExit) => {
      quitHold.request(() => {
        atExit();
        exitNow();
      });
    },
    ranBefore: async () => await Promise.resolve(!isFirstRun),
    relaunch: () => {
      app.relaunch();
    },
    setTimer,
    store: onboardingStore,
    tagline: SHELF_TAGLINE,
    tile: appTile.view,
    warn: (message) => {
      console.warn(message);
    },
    window: onboardingWindow,
  });

  onQuitCancelled = onboarding.quitCancelled;
  onboardingWindow.onClose(onboarding.close);

  /**
   * One poll for Accessibility: Double Shift starts once it is granted, and
   * the onboarding's row turns green. Every 3 s until then, every 500 ms
   * while the onboarding shows that row.
   */
  const accessibilityPoll = createPoller({
    check: () => {
      startKeys();
      onboarding.observe();

      return !keysRunning;
    },
    setTimer,
  });

  accessibilityPoll.start();

  /** Watching the Desktop and Documents folders can raise macOS's folder prompts: not while the first-run onboarding is under way. */
  const startScreenshots = (): void => {
    if (onboarding.settled() && settings.current().screenshotCards) {
      screenshots.start();
    }
  };

  const onboardingServer = serveContract(
    onboardingContract,
    shelfOnboardingHandlers({
      fitHeight: onboardingWindow.fitHeight,
      onboarding,
      setup,
      startDrag: appTile.drag,
    }),
    {
      appOrigin: appOrigin(),
      ipc: ipcMain,
      onRejected: logRejected,
      target: () => onboardingWindow.webContents,
    }
  );

  showOnboardingView = (view) => {
    onboardingServer.emit("view", view);
  };

  showSetup = () => {
    onboardingServer.emit("setup", setup.view());
  };

  /**
   * The waiting picture the drawing window works on, while the window's
   * opening is still the one that showed it. Another opening (New Drawing,
   * Annotate on the shelf) replacing a clean one lets go of it: its saves
   * and its close are its own, and the draft waits for Quick Capture's next
   * open.
   */
  const currentShotEdit = (): typeof editingShot => {
    if (editingShot !== null && drawing.view()?.seq !== editingShot.seq) {
      editingShot = null;
    }

    return editingShot;
  };

  // Why the last save of a waiting picture during a held quit didn't keep it, for the quit's prompt.
  let shotQuitError: string | null = null;

  /** The waiting picture the drawing window shows, as taken; no image under a drawing. Null while it shows none. */
  const shotInDrawing = (): {
    readonly image: Uint8Array | null;
  } | null => {
    const editing = currentShotEdit();

    if (editing === null) {
      return null;
    }

    const shot = captureShots.get(editing.id);

    if (shot === undefined) {
      return editing.fresh === undefined ? null : { image: null };
    }

    return { image: shotBase(shot)?.toPNG() ?? null };
  };

  /** Quick Capture comes back with its draft once the drawing window lets go of its picture, unless one is already open. */
  const backToCapture = (): void => {
    editingShot = null;

    if (!captureWindow.isVisible()) {
      openCapture(null);
    }
  };

  /** The waiting picture a Save in the drawing window is for, and the picture it saved; why not, when it can't be. */
  const shotBeingSaved = (
    png: Uint8Array | null
  ):
    | {
        readonly editing: NonNullable<typeof editingShot>;
        readonly shot: PendingShot<NativeImage> | undefined;
        readonly via: PendingShot<NativeImage>["via"];
        readonly drawn: NativeImage;
      }
    | { readonly message: string } => {
    const editing = editingShot;
    const shot = editing === null ? undefined : captureShots.get(editing.id);

    // A New Drawing from Quick Capture has no picture until this first Save.
    if (
      editing === null ||
      (shot === undefined && editing.fresh === undefined)
    ) {
      return { message: "This picture is no longer waiting in Quick Capture." };
    }

    const base = shot === undefined ? null : shotBase(shot);

    const drawn =
      png === null ? base : nativeImage.createFromBuffer(Buffer.from(png));

    return drawn === null || drawn.isEmpty()
      ? { message: "The drawing could not be read." }
      : { drawn, editing, shot, via: shot?.via ?? "drawing" };
  };

  /** Whichever draft was put aside shows a picture edited in the drawing window as it is now. */
  const showEdited = (edited: ComposerAttachment): void => {
    const withEdited = (stash: typeof captureStash): typeof captureStash =>
      stash?.attachments === undefined
        ? stash
        : {
            ...stash,
            attachments: stash.attachments.map((attachment) =>
              attachment.id === edited.id ? edited : attachment
            ),
          };

    captureStash = withEdited(captureStash);
    editStash = withEdited(editStash);
  };

  /** Copies a waiting picture as the shelf copies one, its pins drawn in; a failure says why in a notice. */
  const copyPicture = async (
    image: NativeImage,
    pins: readonly Pin[],
    pixelsPerDip: number
  ): Promise<void> => {
    const { height, width } = image.getSize();

    const png =
      pins.length === 0
        ? image.toPNG()
        : nativeImage
            .createFromBitmap(
              Buffer.from(
                drawPinMarks(
                  { data: image.toBitmap(), height, width },
                  pins,
                  pixelsPerDip
                )
              ),
              { height, width }
            )
            .toPNG();

    const copied = await gate.copyOwn({
      "image/png": new Blob([png], { type: "image/png" }),
    });

    if (!copied.ok && "message" in copied) {
      notify(copied.message, "failed");
    }
  };

  /**
   * Save in the drawing window on a picture waiting in Quick Capture: the
   * picture waits on with the marks drawn in, and the marks and pins beside
   * it to edit again and to save with the note. Copy and Save copies it, pins
   * drawn in, as the shelf copies a picture.
   */
  const saveShotEdit = async (input: {
    readonly copy: boolean;
    readonly forQuit: boolean;
    readonly png: Uint8Array | null;
    readonly marks: readonly StrokeMark[];
    readonly pins: readonly Pin[];
  }): Promise<ActionResult> => {
    // Quick Capture's draft and its pictures live only while Inset runs: a quit can't keep the marks, so Retry says so.
    if (input.forQuit) {
      shotQuitError =
        "The picture waits in Quick Capture, which isn’t kept when Inset quits. Cancel the quit, save the drawing, then save the note.";

      return { message: shotQuitError, ok: false };
    }

    shotQuitError = null;

    const saving = shotBeingSaved(input.png);

    if ("message" in saving) {
      return { message: saving.message, ok: false };
    }

    const { drawn, editing, shot, via } = saving;

    // A new drawing joins the note being written when it is saved: the one that shows, or the draft that waits; never past the pictures a note holds.
    const joining =
      shot === undefined && editing.fresh !== undefined
        ? await planJoin(1)
        : null;

    if (shot === undefined && joining === null) {
      return {
        message: `A note holds at most ${ATTACHMENTS_MAX} pictures, and Quick Capture holds as many.`,
        ok: false,
      };
    }

    const edit =
      shot === undefined
        ? { base: null, marks: input.marks, pins: input.pins }
        : shotEdit(shot, input.marks, input.pins);

    const kept: PendingShot<NativeImage> = {
      attachment: { ...pendingShot(drawn, via).attachment, id: editing.id },
      image: drawn,
      via,
    };

    const updated = edit === undefined ? kept : { ...kept, edit };

    captureShots.add(updated);

    if (joining === null) {
      showEdited(updated.attachment);
    } else {
      applyJoin(
        joining,
        { attachments: [updated.attachment] },
        { source: editing.fresh?.asking.source ?? null }
      );
    }

    // The marks are kept either way; only the copy can fail, and the notice says so.
    if (input.copy) {
      await copyPicture(drawn, input.pins, shotPixelsPerDip(updated));
    }

    editingShot = null;
    drawing.close();
    backToCapture();

    return { ok: true };
  };

  const drawingServer = serveContract(
    drawingContract,
    {
      cancel: () => {
        drawing.close();
      },
      // The image the window opened on, whatever a save during a held quit has put on the shelf since.
      getImage: async () => {
        const shown = shotInDrawing();

        return shown === null ? await drawingSaves.image() : shown.image;
      },
      getTutorial: () => tutorial.view("drawing"),
      getView: () => drawing.view(),
      menuOpen: (open) => {
        menus.set(drawing.webContents, open);
      },
      setDirty: (dirty) => {
        drawing.setDirty(dirty);
        drawingSaves.changed();
      },
      pinToolPicked: () => {
        tutorial.complete(SHELF_TASK_IDS.pinOrSketch);
      },
      tutorial: (action) => {
        tutorial.act("drawing", action);
      },
      save: async (drawn) => {
        // A picture waiting in Quick Capture takes the marks itself; nothing reaches the shelf until the note is saved.
        if (currentShotEdit() !== null) {
          try {
            return await saveShotEdit(drawn);
          } finally {
            drawing.saveEnded();
          }
        }

        const result = await drawingSaves.save(drawn);

        if (result.ok) {
          tutorial.complete(SHELF_TASK_IDS.pinOrSketch);
        }

        return result;
      },
    },
    {
      appOrigin: appOrigin(),
      ipc: ipcMain,
      onRejected: logRejected,
      target: () => drawing.webContents,
    }
  );

  // Unsaved marks are never replaced by another drawing: their window comes forward instead, and says why.
  const keepDrawing = (): void => {
    drawing.bringForward();
    drawingServer.emit("openRefused", null);
  };

  const newDrawing = (): void => {
    if (drawing.isDirty()) {
      keepDrawing();

      return;
    }

    drawingSaves.open({ kind: "new" });
    drawing.open({ image: null, marks: [], pinMode: false });
    // New Drawing, by its keys or the menu, is the task: the item need not be saved.
    tutorial.complete(SHELF_TASK_IDS.pinOrSketch);
  };

  /** Annotate on the picture the window already shows only brings it forward; other unsaved marks keep the window. True when the window is taken. */
  const drawingTaken = (target: DrawingTarget): boolean => {
    if (!drawing.isDirty()) {
      return false;
    }

    if (sameTarget(drawingSaves.target(), target)) {
      drawing.bringForward();
    } else {
      keepDrawing();
    }

    return true;
  };

  /** An item's picture as the shelf holds it now. */
  const pictureAt = (
    target: Extract<DrawingTarget, { readonly kind: "attachment" }>
  ): { readonly picture: Picture; readonly pins: readonly Pin[] } | null => {
    const attachment = attachmentIn(
      controller.item(target.id),
      target.attachmentId
    );

    return attachment?.kind === "image"
      ? { picture: attachment, pins: attachment.pins }
      : null;
  };

  /** Opens an item's picture to draw on, with the marks a save kept beside it to edit again. False when the window stays as it was. */
  const openPicture = async (
    target: Extract<DrawingTarget, { readonly kind: "attachment" }>,
    pinMode = false
  ): Promise<boolean> => {
    const before = pictureAt(target);

    if (before === null || drawingTaken(target)) {
      return false;
    }

    const opening = await drawingSaves.opening(before.picture);
    const now = pictureAt(target);

    // Anything can happen while the marks are read: the window and the picture are checked again, as they are now.
    if (now === null || drawingTaken(target)) {
      return false;
    }

    if (
      now.picture.image.file !== before.picture.image.file ||
      now.picture.scene?.file !== before.picture.scene?.file
    ) {
      return await openPicture(target, pinMode);
    }

    const { picture } = opening;

    drawingSaves.open(target, opening);
    e2eLog("drawingShown", { itemId: target.id });
    drawing.open({
      image:
        picture === null
          ? null
          : {
              heightPx: picture.heightPx,
              pixelsPerDip: picture.pixelsPerDip,
              url: insetUrl.attachment(picture.file),
              widthPx: picture.widthPx,
            },
      marks: openedMarks(
        opening.marks,
        now.pins,
        now.picture.image.pixelsPerDip
      ),
      pinMode,
    });

    return true;
  };

  /** Opens an attached file in the app the system gives its kind, from a named copy in a place of its own (exports.ts createOpenedStaging): the shelf's own stays as it was added. */
  const openAttachedFile = async (
    id: ItemId,
    attachment: AttachedFile
  ): Promise<void> => {
    const { name } = attachment.file;

    const failed = (): void => {
      notify(`Couldn’t open ${name}`, "failed");
    };

    await contained(async () => {
      const stored = store.attachmentPath(attachment.file.stored);

      const copy =
        stored === null
          ? null
          : opened.copy(id, attachedFileName(attachment), stored);

      // openPath says what went wrong in its answer, and throws nothing.
      if (copy === null || (await shell.openPath(copy)) !== "") {
        failed();
      }
    }, failed);
  };

  // Attachments: what the shelf page asks for an item's pictures and files (attachments.ts).

  /** What attaching did, once the disk holds what landed: a failed write is said with the rest. */
  const attachedOnDisk = async (
    outcome: AttachOutcome
  ): Promise<AttachResult> => {
    const result = attachResult(outcome);

    if (result.attached.length === 0) {
      return result;
    }

    const written = await withinWait(
      controller.persisted(controller.snapshot().rev),
      setTimer
    );

    return written.ok
      ? result
      : {
          ...result,
          message: [result.message, written.message]
            .filter((each) => each !== null)
            .join(" "),
        };
  };

  /** Says what attaching to an item did: how many landed, or why not. */
  const noticeAttached = async (
    id: ItemId,
    outcome: AttachOutcome
  ): Promise<void> => {
    const { attached, message } = await attachedOnDisk(outcome);

    if (message !== null) {
      notify(message, "failed");

      return;
    }

    const item = controller.item(id);

    if (attached.length > 0 && item !== undefined) {
      const count =
        attached.length === 1 ? "1 file" : `${attached.length} files`;

      notify(`Attached ${count} to “${excerpt(itemText(item))}”`);
    }
  };

  /** Drags one of an item's pictures or files out as a named file. */
  const dragAttachmentOut = async (
    id: ItemId,
    attachmentId: AttachmentId
  ): Promise<void> => {
    const attachment = attachmentIn(controller.item(id), attachmentId);
    let staged: ReturnType<typeof stageAttachment> = null;

    try {
      staged = attachment === null ? null : stageAttachment(id, attachment);
    } catch (error) {
      console.warn("Could not stage the dragged file.", error);
    }

    if (staged !== null) {
      shelf.webContents.startDrag({
        file: staged.file,
        icon:
          staged.icon ??
          (await app.getFileIcon(staged.file, { size: "normal" })),
      });
    }
  };

  // The card's own file dropped back on the shelf goes through the card's add, so a screenshot keeps one place.
  const shotDrop = createShotDrop({
    addFiles,
    added: shotLanded,
    attachFiles: async (id, paths) =>
      await attachedOnDisk(await attachments.attachFilesTo(id, paths)),
    dragFailed: (why) => {
      notify(`The screenshot couldn’t be dragged: ${why}`, "failed");
    },
    dropFailed: (why) => {
      console.warn(`A drop on the shelf failed: ${why}`);
      notify(`The drop couldn’t be finished: ${why}`, "failed");
    },
    dropped: (to) => {
      e2eLog("shotDropped", { to });
    },
    saves: shotSaves,
    stage: (shot, folder, name) => shotStaging.write(folder, name, shot.png),
    unstage: (file) => {
      try {
        shotStaging.remove(file);
      } catch (error) {
        // Windows keeps a file another app has open: the router keeps its record, and the sweep at quit tries again.
        console.warn(
          `A dragged screenshot's copy couldn't be removed: ${errorMessage(error)}`
        );
      }
    },
  });

  const attachmentHandlers = {
    newDrawingFor: (id: ItemId): void => {
      if (drawing.isDirty()) {
        keepDrawing();

        return;
      }

      if (controller.item(id) !== undefined) {
        drawingSaves.open({ id, kind: "newAttachment" });
        drawing.open({ image: null, marks: [], pinMode: false });
      }
    },
    openAttachment: ({
      attachmentId,
      id,
      pinMode,
      row,
    }: {
      readonly attachmentId: AttachmentId;
      readonly id: ItemId;
      readonly pinMode: boolean;
      readonly row?: true | undefined;
    }): void => {
      const attachment = attachmentIn(controller.item(id), attachmentId);

      if (attachment?.kind === "file") {
        void openAttachedFile(id, attachment);

        return;
      }

      void openPicture(
        row === true
          ? { attachmentId, id, kind: "attachment", row }
          : { attachmentId, id, kind: "attachment" },
        pinMode
      );
    },
    showAttachmentFile: ({
      attachmentId,
      id,
    }: {
      readonly attachmentId: AttachmentId;
      readonly id: ItemId;
    }): void => {
      void contained(
        async () => {
          const origin = attachmentIn(
            controller.item(id),
            attachmentId
          )?.origin;

          if (origin === undefined) {
            return;
          }

          await showFile(origin, {
            foundAt,
            notify: (message) => {
              notify(message, "failed");
            },
            openFolder: async (folder) => await shell.openPath(folder),
            reveal: (file) => {
              shell.showItemInFolder(file);
            },
          });
        },
        () => {
          notify("Couldn’t show this file in its folder", "failed");
        }
      );
    },
    addFilesTo: async ({
      id,
      paths,
    }: {
      readonly id: ItemId;
      readonly paths: readonly string[];
    }): Promise<AttachResult> =>
      refuseCaptureDrag(paths)
        ? { attached: [], message: null }
        : await shotDrop.onItem(id, paths),
    pasteImageTo: async ({
      bytes,
      id,
    }: {
      readonly bytes: Uint8Array | null;
      readonly id: ItemId;
    }): Promise<AttachResult> =>
      await attachedOnDisk(await attachments.pasteImageTo(id, bytes)),
    pickFilesFor: (id: ItemId): void => {
      void (async () => {
        const picked = await dialog.showOpenDialog(shelf.dialogParent, {
          properties: ["openFile", "multiSelections"],
          title: "Attach Files",
        });

        if (!picked.canceled && picked.filePaths.length > 0) {
          await noticeAttached(
            id,
            await attachments.attachFilesTo(id, picked.filePaths)
          );
        }
      })();
    },
    startAttachmentDrag: ({
      attachmentId,
      id,
    }: {
      readonly attachmentId: AttachmentId;
      readonly id: ItemId;
    }): void => {
      void dragAttachmentOut(id, attachmentId);
    },
  };

  const openItemLink = ({
    id,
    url,
  }: {
    readonly id: ItemId;
    readonly url?: string;
  }): void => {
    void contained(
      async () => {
        await openSource(id, url);
      },
      () => {
        notify("Couldn’t open where this item came from", "failed");
      }
    );
  };

  const reopenItemWindows = ({
    id,
    windowId,
  }: {
    readonly id: ItemId;
    readonly windowId?: WindowRef["id"];
  }): void => {
    const windows = (controller.item(id)?.windows ?? []).filter(
      (window) => windowId === undefined || window.id === windowId
    );

    // One after another, so each window comes forward in turn and the last stays in front.
    void (async () => {
      for (const window of windows) {
        try {
          // oxlint-disable-next-line no-await-in-loop -- in order, on purpose
          await reopenWindow(window);
        } catch {
          // A page or folder that didn't open leaves the rest to try.
        }
      }
    })();
  };

  const runNativeEdit = (
    contents: WebContents,
    action: "copy" | "undo" | "redo" | "selectAll"
  ): void => {
    if (action === "copy") {
      gate.copySelection(contents);
    } else if (action === "selectAll") {
      contents.selectAll();
    } else if (action === "redo") {
      contents.redo();
    } else {
      contents.undo();
    }
  };

  const archiveServer = serveContract(
    archiveContract,
    {
      apply: (op) => {
        // Only the emptied items' staged copies go: a file copied from the shelf may still be on the clipboard.
        const emptied =
          op.type === "emptyArchive"
            ? archivedItems(controller.view().doc).map((item) => item.id)
            : [];

        controller.apply(op);

        if (op.type === "remove") {
          clearCopies(op.id);
        }

        for (const id of emptied) {
          clearCopies(id);
        }
      },
      close: () => {
        archiveWindow.close();
      },
      copy: copies.copy,
      getView: archiveView,
      menuOpen: (open) => {
        menus.set(archiveWindow.webContents, open);
      },
      nativeEdit: (action) => {
        runNativeEdit(archiveWindow.webContents, action);
      },
      openLink: openItemLink,
      reopenWindow: reopenItemWindows,
    },
    {
      appOrigin: appOrigin(),
      ipc: ipcMain,
      onRejected: logRejected,
      target: () => archiveWindow.webContents,
    }
  );

  const openArchive = (query?: string): void => {
    if (query !== undefined) {
      archiveQuerySeq += 1;
      archiveQuery = { query, seq: archiveQuerySeq };
      archiveServer.emit("view", archiveView());
    }

    archiveWindow.open();
  };

  const shelfServer = serveContract(
    shelfContract,
    {
      ...attachmentHandlers,
      addFiles: async (paths) =>
        refuseCaptureDrag(paths)
          ? { message: "", ok: false }
          : await shotDrop.onShelf(paths),
      apply: (op) => {
        controller.apply(op.type === "compose" ? shelfHere.typed(op) : op);

        if (op.type === "toggleDone" && controller.item(op.id)?.done === true) {
          tutorial.complete(SHELF_TASK_IDS.checkOrCopy);
        }

        if (op.type === "remove") {
          clearCopies(op.id);
        }
      },
      attachFiles: () => {
        void pickFiles();
      },
      copy: copies.copy,
      copyDetails: copies.copyDetails,
      copyList: copies.copyList,
      copySource: copies.copySource,
      copyWithLink: copies.copyWithLink,
      // An item deleted since the shelf asked links nothing: the picker would offer a new link instead.
      linkWindows: (id) => {
        if (controller.item(id) !== undefined) {
          openPicker(id);
        }
      },
      newWindowLink: () => {
        openPicker(null);
      },
      reopenWindow: reopenItemWindows,
      dismissProblem: () => {
        controller.setStatus({ problem: null });
      },
      retrySave: async () => await withinWait(controller.flush(), setTimer),
      answerQuit: quitHold.answer,
      discardChanges: (id) => {
        controller.discard(id);
      },
      drafts: pageSettle.setDrafts,
      settled: pageSettle.answered,
      getTutorial: () => tutorial.view(HOME_PAGE),
      getView: () => pageView(),
      gettingStarted: () => {
        tutorial.showChecklist();
      },
      paletteOpened: () => {
        tutorial.complete(SHELF_TASK_IDS.commandPalette);
      },
      hide: () => {
        shelf.hide();
      },
      menuOpen: (open) => {
        menus.set(shelf.webContents, open);
      },
      noticeShown: ({ message, tone }) => {
        e2eLog("noticeShown", { text: message, tone, via: "shelf" });
      },
      getShortcuts: shortcutsView,
      recordingShortcut: (on) => {
        globalKeys.pause(on);

        if (!on) {
          // The keys are tried again: the sheet and the tray learn which ones work.
          shortcutsChanged();
        }

        e2eLog("recordingShortcut", { on });
      },
      setShortcut: async ({ binding, id }) =>
        await saveShortcuts(
          changeShortcut(settings.current().shortcuts, id, binding, isMac)
        ),
      resetShortcut: async (id) =>
        await saveShortcuts(
          resetShortcut(settings.current().shortcuts, id, isMac)
        ),
      nativeEdit: (action) => {
        runNativeEdit(shelf.webContents, action);
      },
      newDrawing,
      openHelp,
      setUpDoubleShift: () => {
        // oxlint-disable-next-line no-use-before-define -- the onboarding is made once the quit path it reopens through exists.
        onboarding.open("accessibility");
      },
      openLink: openItemLink,
      openArchive: (query) => {
        openArchive(query);
      },
      openSettings: () => {
        settingsWindow.open();
      },
      takeScreenshot: shootIntoShelf,
      saveScreenshot: () => {
        void takeScreenshot();
      },
      discardAttachments: (ids) => {
        shelfShots.drop(ids);
      },
      submitNote: async ({
        attachments: waiting,
        description,
        due,
        here,
        keepBullets,
        reveal,
        section,
        steps,
        text,
      }): Promise<NoteResult> => {
        const shots = shelfShots.take(waiting);

        const sectionId = noteSectionId(section);

        const id = await saveComposed({
          context: shelfHere.contextFor(here),
          details: { description, due, keepBullets, steps },
          sectionId,
          shots,
          text,
        });

        if (id === null) {
          return { message: "Nothing to add.", ok: false };
        }

        // Elsewhere, the shelf stays where it is and its notice offers to show the note.
        if (reveal) {
          controller.focus(id);
        }

        return {
          itemId: id,
          ok: true,
          sectionId,
          sectionName: sectionNameFor(sectionId),
        };
      },

      pasteImage: (bytes) => {
        void pasteImage(bytes);
      },
      setFloatOnTop,
      snapBack,
      openChangelog: () => {
        changelogWindow.open();
      },
      sendFeedback: () => {
        sendFeedback();
      },
      tutorial: (action) => {
        tutorial.act(HOME_PAGE, action);
      },
    },
    {
      appOrigin: appOrigin(),
      ipc: ipcMain,
      onRejected: logRejected,
      target: () => shelf.webContents,
    }
  );

  drawing.onView((view) => {
    drawingServer.emit("view", view);
  });
  askDrawingToSave = () => {
    drawingServer.emit("saveForQuit", null);
  };

  drawing.onCloseRequest(() => {
    drawingServer.emit("confirmClose", drawingSaves.kept());
  });

  drawing.onHidden(() => {
    drawingSaves.hidden();

    // Closed without a save: Quick Capture comes back with the picture as it was.
    if (currentShotEdit() !== null) {
      backToCapture();
    }
  });

  /** The card and its screenshot go, by a menu choice made while the card has the keyboard. */
  const closeShot = (returnFocus: boolean): void => {
    const current = shotSaves.shot();

    if (current === null) {
      screenshotCard.hide({ returnFocus });
    } else {
      shotSaves.done(current, { returnFocus });
    }
  };

  const screenshotServer = serveContract(
    screenshotContract,
    {
      addToItem: ({ id: named, seq }) => {
        void (async () => {
          const id = await shotSaves.addToItem(seq, named);

          if (id !== null) {
            shotLanded("item", id);
          }
        })();
      },
      addToShelf: ({ details, keepSource, note, section, seq }) => {
        void (async () => {
          const placed = await shotSaves.addToShelf(seq, {
            context: await shotContext(seq, keepSource),
            details,
            note,
            sectionId: noteSectionId(section),
          });

          if (placed !== null) {
            shotLanded("shelf", placed.item);
          }
        })();
      },
      annotate: ({ details, keepSource, note, section, seq }) => {
        void (async () => {
          const placed = await shotSaves.addToShelf(seq, {
            context: await shotContext(seq, keepSource),
            details,
            note,
            sectionId: noteSectionId(section),
          });

          // Not saved: the card says why and offers Retry.
          if (placed === null) {
            return;
          }

          const { item: id } = placed;

          // An open drawing keeps its marks; the screenshot is only saved then.
          if (drawing.isVisible()) {
            shotAdded("shelf", id);

            return;
          }

          controller.focus(id, { keepDetails: true });

          // Unsaved marks that took the window meanwhile keep it; the screenshot is only saved then.
          if (
            !(await openPicture({
              attachmentId: placed.attachment,
              id,
              kind: "attachment",
              row: true,
              screenshot: true,
            })) &&
            controller.item(id) !== undefined
          ) {
            shotAdded("shelf", id);
          }
        })();
      },
      copy: (seq) => {
        const current = shotSaves.current(seq);

        if (current === null) {
          return;
        }

        void (async () => {
          const copied = await copies.copyScreenshot(current.png);

          if (!copied.ok) {
            // The card stays, so the screenshot isn't lost. A copy a newer one took the place of says nothing.
            if (!("superseded" in copied)) {
              notify(copied.message, "failed");
            }

            return;
          }

          shotSaves.done(current);
          notify("Copied screenshot");
        })();
      },
      dismiss: (seq) => {
        const current = shotSaves.current(seq);

        if (current !== null) {
          shotSaves.done(current);
        }
      },
      getTutorial: () => tutorial.view("screenshot"),
      getView: () => screenshotCard.view(),
      hold: (seq) => {
        if (shotSaves.current(seq) !== null) {
          screenshotCard.hold();
        }
      },
      hover: screenshotCard.hover,
      write: ({ seq, text }) => {
        void shotToCapture(seq, text ?? "");
      },
      tutorial: (action) => {
        tutorial.act("screenshot", action);
      },
      saveToDownloads: (seq) => {
        const current = shotSaves.current(seq);

        if (current === null) {
          return;
        }

        shotSaves.done(current);
        void (async () => {
          try {
            await writeFile(
              await freePath(
                app.getPath("downloads"),
                screenshotFileName(new Date())
              ),
              current.png
            );
            notify("Saved to Downloads");
          } catch (error) {
            controller.setStatus({
              problem: `The screenshot couldn’t be saved: ${errorMessage(error)}`,
            });
          }
        })();
      },
      startDrag: ({ details, keepSource, note, section, seq }) => {
        // A copy of the drag's own: dropped back on the shelf, it goes the card's way, with the composer's caption.
        const drag = shotDrop.drag(seq, {
          context: shotContextNow(seq, keepSource),
          details,
          note,
          sectionId: pickedSectionId(section),
        });

        if (drag === null) {
          return;
        }

        screenshotCard.webContents.startDrag({
          file: drag.file,
          icon: drag.shot.image.resize({ width: 128 }),
        });
      },
    },
    {
      appOrigin: appOrigin(),
      ipc: ipcMain,
      onRejected: logRejected,
      target: () => screenshotCard.webContents,
    }
  );

  screenshotCard.onView((view) => {
    screenshotServer.emit("view", view);
  });

  /**
   * Quick Capture's Save: an open shelf shows the item, and the notice says
   * what was saved whether the shelf is open or not.
   */
  const confirmCapture = (id: ItemId | null, title: string): void => {
    if (id !== null && shelf.isVisible()) {
      controller.focus(id);
    }

    noticeSaved(id, title);
  };

  /** The windows linked in Quick Capture, at the end of the new item's list. */
  const attachLinked = (
    id: ItemId | null,
    linked: readonly WindowRef[]
  ): void => {
    if (id !== null && linked.length > 0) {
      controller.apply({ id, type: "attachWindows", windows: [...linked] });
    }
  };

  /** Quick Capture's note without a kept selection: what was typed, with its source, windows and pictures. */
  const saveTypedCapture = async ({
    details,
    files,
    linked,
    section,
    source,
    text,
    waiting,
  }: {
    readonly details: CaptureDetails;
    readonly files: readonly string[];
    readonly linked: readonly WindowRef[];
    readonly section: NoteSection | null;
    readonly source: ItemContext | null;
    readonly text: string;
    readonly waiting: readonly string[];
  }): Promise<CaptureSubmitResult> => {
    // Words are saved as typed: "# Name" is a note like any other. With none, a note with
    // windows or a source is named after them; with pictures it needs no words.
    const typed = text.trim();

    // Files alone name the note after the first of them, as windows alone name it after theirs.
    const note =
      captureText(typed, source, linked) ||
      (waitingFiles(files)[0]?.name ?? "");

    if (note === "" && waiting.length === 0) {
      return { message: "", ok: false };
    }

    const shots = captureShots.take(waiting);

    if (note === "" && shots.length === 0) {
      return { message: "Those pictures are no longer here.", ok: false };
    }

    // Taken before the capture ends, which lets go of the files nothing names.
    const filePaths = takeWaitingFiles(files);

    endCapture();
    captureWindow.hide({ returnFocus: true });

    const sectionId = noteSectionId(section);

    const id = await saveComposed({
      context: source,
      details,
      sectionId,
      shots,
      named: shots.length > 0 || typed !== "" ? "" : note,
      // Pictures alone keep no words: the entry reads as the picture.
      text: typed,
    });

    attachLinked(id, linked);
    attachWaitingFiles(id, filePaths);
    confirmCapture(id, savedTo(sectionId));

    return { ok: true };
  };

  /** A kept selection as a new item, the typed note its description: Quick Capture's Save, and a prototype's save at once. */
  const addSelection = ({
    context,
    details: { description, due, keepBullets, steps },
    linked,
    sectionId,
    selection,
    text,
  }: {
    readonly context: ItemContext | null;
    readonly details: CaptureDetails;
    readonly linked: readonly WindowRef[];
    readonly sectionId: SectionId;
    readonly selection: CapturedSelection;
    readonly text: string;
  }): ItemId | null => {
    // The typed note is the description here; its checklist lines still become steps.
    const typed = noteSteps(
      text,
      { keepBullets, steps },
      { needsWords: false }
    );

    const id = controller.apply({
      context,
      description: mergeDescription(typed.text, description ?? ""),
      html: selection.html,
      sectionId,
      text: selection.text,
      type: "addText",
      via: "selection",
    });

    attachLinked(id, linked);

    // The explicit Description already went into the merged one.
    if (id !== null) {
      for (const op of detailOps(id, { due, steps }, randomUUID, typed.steps)) {
        controller.apply(op);
      }
    }

    return id;
  };

  /**
   * Quick Capture opened on what the receipt named adds to it: the note
   * joins its description, steps follow its own, and Due, a picked section, pictures and windows apply to
   * it. Null when the item is gone: the capture then saves as a new one.
   */
  const editCapture = async (
    id: ItemId,
    {
      details: { description, due, keepBullets, steps },
      files,
      linked,
      section,
      text,
      waiting,
    }: {
      readonly details: CaptureDetails;
      readonly files: readonly string[];
      readonly linked: readonly WindowRef[];
      readonly section: NoteSection | null;
      readonly text: string;
      readonly waiting: readonly string[];
    }
  ): Promise<CaptureSubmitResult | null> => {
    const item = controller.item(id);

    if (item === undefined) {
      return null;
    }

    const typed = noteSteps(
      text,
      { keepBullets, steps },
      { needsWords: false }
    );

    const words = typed.text.trim();
    // A screenshot saved without words takes the note as its words.
    const asWords = item.text.trim() === "" && words !== "";

    if (asWords) {
      controller.apply({ id, text: words, type: "editText" });
    }

    const added = mergeDescription(asWords ? "" : words, description ?? "");

    if (added !== "") {
      controller.apply({
        description: mergeDescription(item.description, added),
        id,
        type: "setDescription",
      });
    }

    const newSteps = detailOps(id, { steps }, randomUUID, typed.steps).flatMap(
      (op) => (op.type === "setSteps" ? op.steps : [])
    );

    if (newSteps.length > 0) {
      controller.apply({
        id,
        steps: [...item.steps, ...newSteps].slice(0, STEPS_MAX),
        type: "setSteps",
      });
    }

    if (due !== undefined && due !== null) {
      controller.apply({ due, id, type: "setDue" });
    }

    if (section !== null) {
      const sectionId = noteSectionId(section);

      if (sectionId !== item.sectionId) {
        controller.apply({ id, sectionId, type: "moveItem" });
      }
    }

    attachLinked(id, linked);
    attachWaitingFiles(id, takeWaitingFiles(files));

    const shots = captureShots.take(waiting);

    endCapture();
    captureWindow.hide({ returnFocus: true });

    const attached: Attachment[] = [];

    for (const shot of shots.slice(0, ATTACHMENTS_MAX)) {
      // oxlint-disable-next-line no-await-in-loop -- one write at a time, in the order taken.
      attached.push(await storeShot(shot));
    }

    if (attached.length > 0) {
      controller.apply({ attachments: attached, id, type: "attach" });
    }

    confirmCapture(id, "Added to the saved item");

    return { ok: true };
  };

  const submitCapture = async ({
    attachments: waiting = [],
    files = [],
    description,
    due,
    keepBullets,
    keepSelection,
    keepSource = true,
    section,
    seq,
    steps,
    text,
    windows: keptIds,
  }: CaptureDetails & {
    readonly attachments?: readonly string[];
    readonly files?: readonly string[];
    readonly keepSelection: boolean;
    readonly keepSource?: boolean | undefined;
    readonly section: NoteSection | null;
    readonly seq: number;
    readonly text: string;
    readonly windows?: readonly CaptureWindowChoice[] | undefined;
  }): Promise<CaptureSubmitResult> => {
    if (pendingCapture?.seq !== seq) {
      return { message: "This capture is no longer active.", ok: false };
    }

    const linked = keptWindows(pendingCapture.windows, keptIds).map(
      ({ window }) => window
    );

    // Opened by the second key: Save adds to the item the receipt named, while it is still on the shelf.
    if (pendingCapture.editing !== undefined) {
      const edited = await editCapture(pendingCapture.editing, {
        details: { description, due, keepBullets, steps },
        files,
        linked,
        section,
        text,
        waiting,
      });

      if (edited !== null) {
        return edited;
      }
    }

    if (pendingCapture.selection !== null && keepSelection) {
      const sectionId = noteSectionId(section);

      const id = addSelection({
        // The chip's ✕ saves the selection without where it came from, also when it was removed before a screenshot.
        context: keepSource ? pendingCapture.source : null,
        details: { description, due, keepBullets, steps },
        linked,
        sectionId,
        selection: pendingCapture.selection,
        text,
      });

      const shots = captureShots.take(waiting);

      attachWaitingFiles(id, takeWaitingFiles(files));
      endCapture();
      captureWindow.hide({ returnFocus: true });
      tutorial.complete(SHELF_TASK_IDS.doubleShift);

      // Pictures taken beside a selection are attached to its entry, in the order taken.
      const attached: Attachment[] = [];

      if (id !== null) {
        for (const shot of shots.slice(0, ATTACHMENTS_MAX)) {
          // oxlint-disable-next-line no-await-in-loop -- one write at a time, in the order taken.
          attached.push(await storeShot(shot));
        }

        if (attached.length > 0) {
          controller.apply({ attachments: attached, id, type: "attach" });
        }

        e2eLog("itemAdded", {
          attachments: attached.length,
          itemId: id,
          via: "selection",
        });
      }

      confirmCapture(id, savedTo(sectionId));

      return { ok: true };
    }

    return await saveTypedCapture({
      details: { description, due, keepBullets, steps },
      files,
      linked,
      section,
      source: keepSource ? pendingCapture.source : null,
      text,
      waiting,
    });
  };

  /** Sends a menu choice to the shelf, showing it first, since it acts on the shelf's own state. */
  const commandShelf = async (command: ShelfCommand): Promise<void> => {
    if (!shelf.isFocused()) {
      await showShelf();
    }

    sendCommand?.(command);
  };

  const captureServer = serveContract(
    captureContract,
    {
      // Quick Capture stays open: what was typed, selected or detailed is not part of a dropped file. The card's own file goes the card's way, so a screenshot keeps one place.
      addFiles: async (paths) =>
        refuseCaptureDrag(paths)
          ? { message: "", ok: false }
          : await shotDrop.onShelf(paths),
      // Attach Files: the files picked wait beside this note, as its pictures do, and are attached once it is saved; Quick Capture comes back with them, or as it was after a cancel.
      attachFiles: ({ draft, seq }) => {
        const asking = pendingCapture;

        if (asking?.seq !== seq) {
          return;
        }

        stashDraft(draft);
        pendingCapture = null;
        captureWindow.hide({ returnFocus: false });
        void (async () => {
          const paths = await chooseFiles();

          const joining = paths.length > 0 ? await planJoin(0) : null;

          if (joining !== null) {
            const picked = paths.map((file) => {
              const id = randomUUID();

              captureFiles.set(id, { name: path.basename(file), path: file });

              return { id, name: path.basename(file) };
            });

            // The files join the note being written now: the draft put aside for them, or the one that shows if it was opened meanwhile.
            applyJoin(joining, { files: picked }, { source: asking.source });
          }

          if (!captureWindow.isVisible()) {
            openCapture(null);
          }
        })();
      },
      dismiss: (seq) => {
        if (pendingCapture?.seq === seq) {
          endCapture();
          captureWindow.hide({ returnFocus: true });
        }
      },
      putAside: ({ draft, seq }) => {
        if (pendingCapture?.seq === seq) {
          stashDraft(draft);
          pendingCapture = null;
          captureWindow.hide({ returnFocus: true });
        }
      },
      fitHeight: captureWindow.fitHeight,
      copyPicture: ({ id, seq }) => {
        const shot = captureShots.get(id);

        if (pendingCapture?.seq !== seq || shot === undefined) {
          return;
        }

        void (async () => {
          await copyPicture(
            shot.image,
            shot.edit?.pins ?? [],
            shotPixelsPerDip(shot)
          );
          notify("Copied picture");
        })();
      },
      dragPicture: ({ id, seq }) => {
        const shot = captureShots.get(id);

        if (pendingCapture?.seq !== seq || shot === undefined) {
          return;
        }

        try {
          const file = shotStaging.write(
            path.join("capture", randomUUID()),
            shot.via === "drawing" ? "Drawing.png" : "Screenshot.png",
            shot.image.toPNG()
          );

          captureDrags.add(file);
          captureWindow.webContents.startDrag({
            file,
            icon: shot.image.resize({ width: 128 }),
          });
        } catch (error) {
          notify(
            `The picture couldn’t be dragged: ${errorMessage(error)}`,
            "failed"
          );
        }
      },
      // A waiting picture clicked: it opens to draw and pin on, and Quick Capture comes back once the window closes.
      editPicture: ({ draft, id, seq }) => {
        const shot = captureShots.get(id);

        if (pendingCapture?.seq !== seq || shot === undefined) {
          return;
        }

        if (drawing.isDirty()) {
          keepDrawing();

          return;
        }

        stashDraft(draft);
        pendingCapture = null;
        captureWindow.hide({ returnFocus: false });

        const base = shotBase(shot);
        const size = base?.getSize();

        // The shelf's own target is a new drawing, which this window never saves to while it shows the picture.
        drawingSaves.open({ kind: "new" });
        drawing.open({
          // A drawing opens on its marks alone, as a New Drawing on the shelf.
          image:
            base === null || size === undefined
              ? null
              : {
                  heightPx: size.height,
                  pixelsPerDip: 1,
                  url: base.toDataURL(),
                  widthPx: size.width,
                },
          marks: openedMarks(
            shot.edit?.marks ?? [],
            shot.edit?.pins ?? [],
            shotPixelsPerDip(shot)
          ),
          pinMode: false,
        });
        editingShot = { id, seq: drawing.view()?.seq ?? -1 };
      },
      getView: () => captureWindow.view(),
      menuOpen: (open) => {
        menus.set(captureWindow.webContents, open);
      },
      // New Drawing: drawn in the drawing window, its Save joins this note as a picture waiting beside it; a close without one brings the draft back as it was.
      newDrawing: ({ draft, seq }) => {
        const asking = pendingCapture;

        if (asking?.seq !== seq) {
          return;
        }

        if (drawing.isDirty()) {
          keepDrawing();

          return;
        }

        if (captureAttachments(draft.attachments).length >= ATTACHMENTS_MAX) {
          sendCaptureCommand?.({
            kind: "say",
            line: `A note holds at most ${ATTACHMENTS_MAX} pictures.`,
          });

          return;
        }

        stashDraft(draft);
        pendingCapture = null;
        captureWindow.hide({ returnFocus: false });
        // The shelf's own target is a new drawing, which this window never saves to while it draws for the note.
        drawingSaves.open({ kind: "new" });
        drawing.open({ image: null, marks: [], pinMode: false });
        editingShot = {
          fresh: { asking, draft },
          id: randomUUID(),
          seq: drawing.view()?.seq ?? -1,
        };
      },
      // Link Window…: the picker opens over Quick Capture, which keeps its draft; the windows join this note.
      newWindowLink: ({ draft, seq }) => {
        if (pendingCapture?.seq === seq) {
          // Windows removed in the page free their places before more are picked.
          pendingCapture = {
            ...pendingCapture,
            windows: keptWindows(pendingCapture.windows, draft.windows),
          };
          openPicker(null, { frontId: pendingCapture.frontId, seq });
        }
      },
      openShelf: ({ draft, seq }) => {
        if (pendingCapture?.seq !== seq) {
          return;
        }

        // The shelf takes the words alone: with details, pictures, a section or a kept selection, Capture stays up beside it.
        if (
          (draft.details !== null && hasDetails(draft.details)) ||
          (draft.attachments ?? []).length > 0 ||
          (draft.section ?? null) !== null ||
          (draft.windows ?? []).length > 0 ||
          (draft.keepSelection && pendingCapture.selection !== null) ||
          // Words written beside a kept source stay with it: the shelf's note field would save them without.
          (draft.keepSource !== false &&
            pendingCapture.source !== null &&
            draft.text.trim() !== "")
        ) {
          void showShelf();

          return;
        }

        const { text } = draft;
        const hasDraft = text.trim() !== "";

        // The walkthrough swallows shelf commands: capture stays, keeping the draft.
        if (hasDraft && tutorial.walking()) {
          return;
        }

        // Capture hides only once the shelf has the draft; a failure leaves it open with the draft.
        void (async () => {
          try {
            await commandShelf(
              hasDraft ? { kind: "newNote", text } : { kind: "newNote" }
            );
          } catch (error) {
            logRejected("openShelf", String(error));

            return;
          }

          if (pendingCapture?.seq === seq) {
            endCapture();
            captureWindow.hide({ returnFocus: false });
          }
        })();
      },
      pasteImage: ({ bytes, seq }) => {
        if (pendingCapture?.seq !== seq) {
          return { message: "This capture is no longer active.", ok: false };
        }

        const image = nativeImage.createFromBuffer(Buffer.from(bytes));

        if (image.isEmpty()) {
          return {
            message: "The pasted data is not an image Inset can read.",
            ok: false,
          };
        }

        // It waits beside the note, and is saved with it.
        const pasted = pendingShot(image, "paste");

        captureShots.add(pasted);

        return { attachment: pasted.attachment, ok: true };
      },
      setHasDraft: captureWindow.setHasDraft,
      stashDraft: ({ draft, request, seq }) => {
        // Only the answer to the ask now waiting counts.
        if (pendingCapture?.seq === seq && request === draftRequest) {
          draftReply?.({ draft });
        }
      },
      // `draft` is kept aside while the selection tool runs, and comes back with the picture beside it.
      takeScreenshot: async ({ draft, seq }) => {
        if (pendingCapture?.seq !== seq) {
          return { message: "This capture is no longer active.", ok: false };
        }

        if (screenshotInFlight) {
          return { message: "", ok: false };
        }

        // Before the draft is put aside: a refusal leaves nothing stashed behind.
        const refused = refuseWithoutScreenAccess();

        if (refused !== null) {
          return refused;
        }

        return await shootIntoCapture(draft);
      },
      submit: async (submission) => await submitCapture(submission),
    },
    {
      appOrigin: appOrigin(),
      ipc: ipcMain,
      onRejected: logRejected,
      target: () => captureWindow.webContents,
    }
  );

  sendCaptureCommand = (command) => {
    captureServer.emit("command", command);
  };

  captureWindow.onView((view) => {
    captureServer.emit("view", view);

    if (view === null) {
      pendingCapture = null;
    }
  });

  const toastServer = serveContract(
    toastContract,
    {
      getView: () => toast.view(),
      hover: (on) => {
        toast.send({ on, type: "hover" });
      },
      open: (seq) => {
        toast.send({ seq, type: "opened" });
      },
      dismiss: (seq) => {
        toast.send({ seq, type: "dismissed" });
      },
    },
    {
      appOrigin: appOrigin(),
      ipc: ipcMain,
      onRejected: logRejected,
      target: () => toast.webContents,
    }
  );

  sendCommand = (command) => {
    // The walkthrough covers the shelf: menu keys (macOS accelerators, and answerMenuKeys on Windows, both
    // before the page sees the key) and the tray act on nothing behind it.
    if (tutorial.walking()) {
      return;
    }

    shelfServer.emit("command", command);
  };

  // The tutorial in every window it hints in: each sees its own part.
  const tutorialPages = new Map([
    [
      "drawing",
      {
        emit: () => {
          drawingServer.emit("tutorial", tutorial.view("drawing"));
        },
        visible: () => drawing.isVisible(),
        webContents: drawing.webContents,
      },
    ],
    [
      "picker",
      {
        emit: () => {
          pickerServer.emit("tutorial", tutorial.view("picker"));
        },
        visible: () => picker.isVisible(),
        webContents: picker.webContents,
      },
    ],
    [
      "screenshot",
      {
        emit: () => {
          screenshotServer.emit("tutorial", tutorial.view("screenshot"));
        },
        visible: () => screenshotCard.isVisible(),
        webContents: screenshotCard.webContents,
      },
    ],
    [
      HOME_PAGE,
      {
        emit: () => {
          shelfServer.emit("tutorial", tutorial.view(HOME_PAGE));
        },
        visible: () => shelf.isVisible(),
        webContents: shelf.webContents,
      },
    ],
  ]);

  pageVisible = (page) => tutorialPages.get(page)?.visible() === true;

  emitTutorial = () => {
    for (const page of tutorialPages.values()) {
      page.emit();
    }
  };

  holdScreenshotCard = () => {
    screenshotCard.hold();
  };

  // A hidden window lets go of the bubble it held, so it never blocks the others.
  for (const [page, { webContents: contents }] of tutorialPages) {
    BrowserWindow.fromWebContents(contents)?.on("hide", () => {
      tutorial.pageClosed(page);
    });
  }

  askPageToSettle = (seq) => {
    shelfServer.emit("settle", seq);
  };

  emitShelfView = () => {
    shelfServer.emit("view", pageView());
  };

  emitCheckedOff = (ids) => {
    shelfServer.emit("checkedOff", ids);
  };

  notify = (message, given, show) => {
    const tone = given ?? "done";
    const via = shelf.isVisible() ? "shelf" : "toast";

    e2eLog("noticeSent", { text: message, tone, via });

    if (via === "shelf") {
      shelfServer.emit(
        "notice",
        show === undefined ? { message, tone } : { message, show, tone }
      );
    } else {
      toast.send({ title: message, tone, type: "notified" });
    }
  };

  const restartToUpdate = (): void => {
    if (updater.state().kind === "ready") {
      quitHold.request(() => {
        // A rejected update leaves the app running: the quit guard lets go of the drawing,
        // and the next Restart or quit runs the save checks again.
        updater.restart(quitHold.resume);
      });
    }
  };

  // What the menu shows; a note being typed changes the document but not this.
  let builtMenu = "";

  const refreshAppMenu = (): void => {
    const { doc, status } = controller.view();

    const shown = JSON.stringify([
      doc.sections,
      doc.activeSectionId,
      doc.items.some(
        (item) =>
          !isArchived(item) &&
          item.done &&
          item.sectionId === doc.activeSectionId
      ),
      status.floatOnTop,
      status.heldInPlace,
      status.feedbackCount,
      updater.state(),
      currentShortcuts(),
      archiveWindow.isFocused(),
    ]);

    if (shown === builtMenu) {
      return;
    }

    builtMenu = shown;

    Menu.setApplicationMenu(
      Menu.buildFromTemplate(
        heldMenuTemplate(
          {
            archiveFocused: archiveWindow.isFocused(),
            doc,
            feedbackCount: status.feedbackCount,
            floatOnTop: status.floatOnTop,
            heldInPlace: status.heldInPlace,
            keys: currentShortcuts(),
            update: updater.state(),
            setUpPermissions: isMac,
          },
          {
            checkForUpdates: updater.check,
            downloadUpdate: updater.download,
            clearDone: () => {
              void commandShelf({ kind: "clearDone" });
            },
            item: (action) => {
              // The Archive has no copy variants; the shelf would show itself and copy something else.
              const archiveCopy =
                archiveWindow.isFocused() &&
                (action === "copyDetails" ||
                  action === "copyWithLink" ||
                  action === "copyList");

              if (!archiveCopy) {
                void commandShelf({ action, kind: "item" });
              }
            },
            closeWindow: () => {
              if (captureWindow.isFocused()) {
                endCapture();
                captureWindow.hide({ returnFocus: true });
              } else if (screenshotCard.isFocused()) {
                closeShot(true);
              } else if (drawing.isFocused()) {
                drawing.requestClose();
              } else if (onboardingWindow.isFocused()) {
                onboarding.close();
              } else if (picker.isFocused()) {
                picker.close();
              } else if (archiveWindow.isFocused()) {
                archiveWindow.close();
              } else if (changelogWindow.isFocused()) {
                changelogWindow.close();
              } else if (settingsWindow.isFocused()) {
                settingsWindow.close();
              } else {
                shelf.hide();
              }
            },
            copy: () => {
              // Try it: the ⌘C that Double Shift sends copies the onboarding's sample text.
              if (onboardingWindow.isFocused()) {
                onboardingWindow.webContents.copy();
              } else if (captureWindow.isFocused()) {
                captureWindow.webContents.copy();
              } else if (screenshotCard.isFocused()) {
                screenshotCard.webContents.copy();
              } else if (archiveWindow.isFocused()) {
                archiveServer.emit("command", { kind: "copy" });
              } else {
                sendCommand?.({ kind: "copy" });
              }
            },
            // The shelf knows what is picked: the picked items, else the section's open ones. The Archive copies no lists.
            copyAsList: () => {
              if (!archiveWindow.isFocused()) {
                void commandShelf({ action: "copyList", kind: "item" });
              }
            },
            find: () => {
              if (archiveWindow.isFocused()) {
                archiveServer.emit("command", { kind: "find" });
              } else {
                void commandShelf({ kind: "find" });
              }
            },
            commandPalette: () => {
              void commandShelf({ kind: "palette" });
            },
            selectAll: () => {
              if (shelf.isFocused()) {
                sendCommand?.({ kind: "selectAll" });
              } else {
                // Settings, the Archive and the drawing's text field keep their own Select All.
                BrowserWindow.getFocusedWindow()?.webContents.selectAll();
              }
            },
            newDrawing: () => {
              if (captureWindow.isFocused()) {
                sendCaptureCommand?.({ kind: "newDrawing" });
              } else {
                newDrawing();
              }
            },
            newNote: () => {
              // Quick Capture already is a new note.
              if (!captureWindow.isFocused()) {
                void commandShelf({ kind: "newNote" });
              }
            },
            field: (field) => {
              // The drawing window has no fields: its ⌘D duplicates the selection, as in Excalidraw.
              if (drawing.isFocused()) {
                // Only ⌘D duplicates: Description's own keys, once moved, do nothing here.
                if (
                  field === "description" &&
                  currentShortcuts().description ===
                    SHORTCUTS.description.default
                ) {
                  drawingServer.emit("edit", "duplicate");
                }
              } else if (captureWindow.isFocused()) {
                // Quick Capture holds the note: its page adds the field, instead of the shelf popping over it.
                sendCaptureCommand?.({ kind: field });
              } else {
                void commandShelf({ field, kind: "field" });
              }
            },
            newWindowLink: () => {
              // Pressing the keys that open the picker is the window link task, as the screenshot keys are theirs.
              tutorial.complete(SHELF_TASK_IDS.windowLink);

              if (captureWindow.isFocused()) {
                sendCaptureCommand?.({ kind: "newWindowLink" });
              } else {
                openPicker(null);
              }
            },
            takeScreenshot: () => {
              tutorial.complete(SHELF_TASK_IDS.screenshot);

              // A visible capture, focused or not, holds a note: its page supplies it.
              if (captureWindow.isVisible()) {
                // The page answers with its own takeScreenshot, carrying the note.
                sendCaptureCommand?.({ kind: "takeScreenshot" });
              } else if (shelf.isFocused()) {
                // The shelf knows whether its note field has focus: it answers with one of its own two.
                sendCommand?.({ kind: "takeScreenshot" });
              } else {
                void takeScreenshot();
              }
            },
            attachFiles: () => {
              if (captureWindow.isFocused()) {
                // The page answers with its own attachFiles(seq), which hides it.
                sendCaptureCommand?.({ kind: "attachFiles" });

                return;
              }

              if (screenshotCard.isFocused()) {
                closeShot(false);
              }

              void pickFiles();
            },
            showShortcuts: () => {
              void commandShelf({ kind: "shortcuts" });
            },
            newSection: () => {
              void commandShelf({ kind: "newSection" });
            },
            openHelp,
            sendFeedback: () => {
              sendFeedback();
            },
            selectSection: (id) => {
              controller.apply({ id, type: "selectSection" });
            },
            setFloatOnTop,
            snapBack,
            openArchive: () => {
              openArchive();
            },
            openSettings: settingsWindow.open,
            restartToUpdate,
            redo: () => {
              if (drawing.isFocused()) {
                drawingServer.emit("edit", "redo");
              } else if (shelf.isFocused()) {
                sendCommand?.({ kind: "redo" });
              } else {
                BrowserWindow.getFocusedWindow()?.webContents.redo();
              }
            },
            setUpPermissions: () => {
              onboarding.open();
            },
            gettingStarted: () => {
              tutorial.showChecklist();
              void showShelf();
            },
            changelog: () => {
              changelogWindow.open();
            },
            undo: () => {
              if (drawing.isFocused()) {
                drawingServer.emit("edit", "undo");
              } else if (captureWindow.isFocused()) {
                captureWindow.webContents.undo();
              } else if (screenshotCard.isFocused()) {
                screenshotCard.webContents.undo();
              } else if (archiveWindow.isFocused()) {
                archiveServer.emit("command", { kind: "undo" });
              } else {
                sendCommand?.({ kind: "undo" });
              }
            },
          },
          isMac
        )
      )
    );

    // Windows gives every window this menu; its shortcuts work with the bar hidden.
    if (!isMac) {
      for (const window of BrowserWindow.getAllWindows()) {
        window.setMenuBarVisibility(false);
      }
    }
  };

  const refreshFloatingViews = (): void => {
    const captureView = captureWindow.view();

    if (captureView !== null) {
      const edited =
        pendingCapture?.editing === undefined
          ? undefined
          : controller.item(pendingCapture.editing)?.sectionId;

      captureWindow.update(
        refreshedCaptureView(captureView, {
          edited,
          fresh: captureSections(),
          shortcuts: addMenuShortcuts(),
        })
      );
    }

    const screenshotView = screenshotCard.view();

    if (screenshotView !== null) {
      screenshotCard.update({
        ...screenshotView,
        ...captureSections(),
        shortcuts: addMenuShortcuts(),
      });
    }
  };

  refreshAppMenu();
  // The menu follows the focused window: the Archive turns off the copies it can't make.
  app.on("browser-window-focus", refreshAppMenu);
  app.on("browser-window-blur", refreshAppMenu);
  shortcutsChanged = () => {
    emitTutorial();
    refreshAppMenu();
    refreshTray();
    refreshFloatingViews();
    shelfServer.emit("shortcuts", shortcutsView());
    setup.shortcutsChanged();
    showSetup();
  };

  updater.subscribe((next, previous) => {
    refreshTray();
    refreshAppMenu();

    const quiet = automaticCheck.active();
    const offered = automaticCheck.observe(next);

    if (next.kind === "downloading" && previous.kind === "available") {
      const keep = channelToKeep(
        settings.current(),
        app.getVersion(),
        next.version
      );

      if (keep !== null) {
        void (async () => {
          try {
            await settings.update({ updateChannel: keep });
          } catch (error) {
            console.warn(`Update channel not saved: ${errorMessage(error)}`);
          }
        })();
      }
    }

    // An update the prompt offers needs no notice as well.
    const notice =
      quiet || offered !== null ? null : updateNotice(previous, next);

    if (notice !== null) {
      notify(notice);
    }

    // A refresh found the latest release while the shelf stayed closed.
    if (previous.kind === "available" && next.kind === "available") {
      heldOffer.hold(next.version);
    }

    if (offered?.timing === "now") {
      void offerUpdate(offered.version);
    } else if (offered !== null) {
      heldOffer.hold(offered.version);
    }

    // The user chose to update: once the download is ready, restart into it.
    // A Quit the user already chose keeps its own outcome: the update then waits for Restart.
    const restartInto = installAfterDownload;

    installAfterDownload = restartChoice(installAfterDownload, next);

    if (
      restartInto !== null &&
      next.kind === "ready" &&
      !quitHold.pending() &&
      !quitHold.exiting()
    ) {
      restartToUpdate();
    }

    updateRestChanged();
  });
  controller.subscribe(() => {
    shelfServer.emit("view", pageView());
    shotSaves.retarget();
    refreshFloatingViews();
    archiveServer.emit("view", archiveView());
    refreshTray();
    refreshAppMenu();
  });
  // A click on the Dock icon brings the shelf back: a minimized one where it was, keeping its keyboard focus.
  app.on("activate", () => {
    if (shelf.isMinimized()) {
      shelf.restore();
    } else if (!shelf.isVisible()) {
      void showShelf();
    }
  });
  // So does opening the app again from Start or a shortcut while it runs.
  app.on("second-instance", () => {
    void showShelf();
  });
  toast.onView((view) => {
    toastServer.emit("view", view);
  });
  shelf.onShown((bounds, how) => {
    // Restored from the taskbar or the Dock, the keyboard stays where it was in the shelf.
    if (how === "opened") {
      shelfServer.emit("shown", null);
    }

    toast.send({ type: "shelfShown" });
    e2eLog("shelfShown", {
      bounds,
      workArea: screen.getDisplayMatching(bounds).workArea,
    });
    refreshTray();
  });
  shelf.onHidden(() => {
    // A source still being read for this opening isn't shown any more.
    shelfOpening += 1;
    shelfHereLoading = false;
    // An opening that closed before a refresh finished no longer counts: the offer waits for the next.
    openedDuringRefresh = false;
    e2eLog("shelfHidden");
    refreshTray();
  });

  // How the shelf last lost the keyboard: the click on the notification-area icon takes it before it arrives.
  let shelfLeft: ShelfLeft | null = null;

  shelf.onBlur(() => {
    // Another window took the keyboard: a source still out for the one the shelf opened beside would name a window it has left.
    if (shelfHereLoading) {
      shelfOpening += 1;
      shelfHereLoading = false;
      emitShelfView();
    }

    shelfHere.left();

    const at = performance.now();

    // The shell has it until a window of the user's is seen with it: the press on the icon is the focus going to the taskbar.
    shelfLeft = { at, toShell: true };
    void followFocus({
      at,
      away: () => shelfLeft?.at === at && !shelf.isFocused(),
      leftOther: () => {
        shelfLeft = { at, toShell: false };
      },
      now: () => performance.now(),
      probe: frontKind,
      wait: delay,
    });
  });

  /** A left click on the Windows icon: shows the shelf, brings it forward, or hides it when it was in front. */
  const clickIcon = (): void => {
    const action = iconClick({
      focused: shelf.isFocused(),
      left: shelfLeft,
      now: performance.now(),
      visible: shelf.isVisible(),
    });

    e2eLog("trayClicked", { kind: action });

    switch (action) {
      case "hide": {
        shelf.hide();
        break;
      }

      case "focus": {
        shelf.focus();
        break;
      }

      case "show": {
        void showShelf({ dock: isMac });
        break;
      }

      default: {
        break;
      }
    }
  };

  const run = (action: TrayAction): void => {
    switch (action) {
      // The tray's menu takes the keyboard while it is open, so the shelf is never in front then: Hide goes by what is on screen.
      case "toggleShelf": {
        if (shelf.isVisible()) {
          shelf.hide();
        } else {
          void showShelf({ dock: isMac });
        }

        break;
      }

      case "setUpPermissions": {
        onboarding.open();
        break;
      }

      case "gettingStarted": {
        tutorial.showChecklist();
        void showShelf({ dock: isMac });
        break;
      }

      case "changelog": {
        changelogWindow.open();
        break;
      }

      case "sendFeedback": {
        sendFeedback();
        break;
      }

      case "openArchive": {
        openArchive();
        break;
      }

      case "openSettings": {
        settingsWindow.open();
        break;
      }

      case "showShortcuts": {
        void commandShelf({ kind: "shortcuts" });
        break;
      }

      case "checkForUpdates": {
        updater.check();
        break;
      }

      case "downloadUpdate": {
        updater.download();
        break;
      }

      case "restartToUpdate": {
        restartToUpdate();
        break;
      }

      default: {
        break;
      }
    }
  };

  /**
   * Shows the app's icon in the Dock, the menu bar or both. Without the Dock
   * icon the app is an accessory, so it has no menu bar of its own either.
   * Elsewhere the tray is the only icon, so it always stays.
   */
  const placeIcon = (place: IconPlace): void => {
    const wantsTray = !isMac || place !== "dock";

    if (wantsTray && tray === null) {
      tray = createTray({
        iconPath: trayIconPath,
        model: () => ({
          mac: isMac,
          setUpPermissions: isMac,
          shelfVisible: shelf.isVisible(),
          keys: {
            openArchive: currentShortcuts().openArchive,
            settings: currentShortcuts().settings,
            shortcuts: currentShortcuts().shortcuts,
            toggleShelf: globalKeys.unavailable().includes("toggleShelf")
              ? null
              : currentShortcuts().toggleShelf,
          },
          feedbackCount: controller.view().status.feedbackCount,
          update: updater.state(),
          version: app.getVersion(),
        }),
        click: clickIcon,
        run,
      });
    } else if (!wantsTray && tray !== null) {
      tray.destroy();
      tray = null;
    }

    if (isMac) {
      app.setActivationPolicy(place === "menuBar" ? "accessory" : "regular");
    }
  };

  placeIcon(settings.current().iconIn);

  const loginRepairMark = path.join(dataDir, "login-item-asked");

  // Not awaited: the question mustn't hold up startup. A failed check or write
  // leaves Open at Login as it was.
  const loginQuestion = offerLoginItemRepairOnce(
    app,
    process.platform,
    {
      done: async () => await exists(loginRepairMark),
      markDone: async () => {
        await writeFile(loginRepairMark, "");
      },
    },
    async () => {
      const { response } = await dialog.showMessageBox({
        buttons: [...LOGIN_ITEM_QUESTION.buttons],
        cancelId: 1,
        defaultId: 0,
        detail: LOGIN_ITEM_QUESTION.detail,
        message: LOGIN_ITEM_QUESTION.message,
        noLink: true,
        type: "question",
      });

      return response === 0;
    }
  ).catch(() => false);

  const settingsView = (): SettingsView => ({
    channelCanChange: channelCanChange(updater.state(), {
      quitting: quitHold.pending() || quitHold.exiting(),
      refreshing: updater.refreshing(),
    }),
    openAtLogin: loginItem.opensAtLogin(),
    permissions: {
      accessibility: permissions.granted("accessibility"),
      screen: permissions.granted("screen"),
    },
    settings: settings.current(),
    tips: tutorial.tips(),
    version: app.getVersion(),
  });

  /** A change from Settings, or from setup's own pages: saved, then the app follows it. */
  const changeSettings = (change: Partial<Settings>): void => {
    const channelChanges =
      effectiveUpdateChannel(
        { ...settings.current(), ...change },
        app.getVersion()
      ) !== updateChannel();

    if (channelChanges) {
      // A check, download or restart under way belongs to the channel it started on.
      if (!settingsView().channelCanChange) {
        // oxlint-disable-next-line no-use-before-define -- the window's server is made just below.
        settingsServer.emit("view", settingsView());

        return;
      }

      // Before the save, so nothing the old channel found can be taken meanwhile.
      updater.reset();
      heldOffer.clear();
    }

    void updateSettings(change, {
      current: settings.current,
      follow: () => {
        if (settings.current().screenshotCards) {
          startScreenshots();
        } else {
          screenshots.stop();
          screenshotCard.hide();
        }

        recall.sync();
        // What an item offers to open follows chat lookups, in a shelf that is open too.
        emitShelfView();
        // A checklist task that needs a setting follows it.
        emitTutorial();

        // The user just chose this channel, so look for its newest version now.
        if (channelChanges && updater.state().kind === "idle") {
          automaticCheck.begin("now", { quiet: false });
          updater.check();
        }
      },
      placeIcon,
      save: async (next) => {
        try {
          await settings.update(next);
        } catch (error) {
          console.warn(`Settings not saved: ${errorMessage(error)}`);
        }
      },
      showView: () => {
        // oxlint-disable-next-line no-use-before-define -- the window's server is made just below.
        settingsServer.emit("view", settingsView());
      },
      window: settingsWindow,
    });
  };

  changeShelfSettings = changeSettings;

  const settingsServer = serveContract(
    settingsContract,
    {
      close: settingsWindow.close,
      fitHeight: settingsWindow.fitHeight,
      getView: settingsView,
      openPane: (pane) => {
        // System Settings' panes exist on macOS only; the page shows no buttons elsewhere.
        if (isMac) {
          shell.openExternal(PRIVACY_PANE_URLS[pane]).catch(ignore);
        }
      },
      resetTutorial: () => {
        tutorial.reset();
        settingsServer.emit("view", settingsView());
        notify("Tutorial reset");
      },
      openPrivacyPolicy: () => {
        void shell.openExternal(PRIVACY_URL);
      },
      showDataFolder: () => {
        // The folder itself, never a file in it: opening a file would hand it to another app.
        shell.openPath(dataDir).catch(ignore);
      },
      setOpenAtLogin: setup.setOpenAtLogin,
      setTips: (on) => {
        tutorial.setTips(on);
        settingsServer.emit("view", settingsView());
      },
      update: changeSettings,
    },
    {
      appOrigin: appOrigin(),
      ipc: ipcMain,
      onRejected: logRejected,
      target: () => settingsWindow.webContents,
    }
  );

  // Settings may have loaded while the question was open: show Turn On's result.
  void (async () => {
    if (await loginQuestion) {
      settingsServer.emit("view", settingsView());
    }
  })();

  // The update channel's select turns off and on with the updater and the quit guard.
  updateRestChanged = () => {
    settingsServer.emit("view", settingsView());
  };

  settingsFocused = () => {
    settingsServer.emit("view", settingsView());
  };

  await Promise.all([
    shelf.load(),
    archiveWindow.load(),
    changelogWindow.load(),
    toast.load(),
    captureWindow.load(),
    screenshotCard.load(),
    drawing.load(),
    settingsWindow.load(),
    picker.load(),
    onboardingWindow.load(),
    appTile.load(),
  ]);

  // The Quit items, the OS quitting the app, and the installer's quit after the update restart.
  app.on("before-quit", (event) => {
    event.preventDefault();

    if (quitHold.exiting()) {
      exitNow();
    } else {
      quitHold.request(exitNow);
    }
  });

  // Windows shutting down or signing out asks every window first.
  shelf.dialogParent.on("query-session-end", (event) => {
    if (
      (controller.unsaved() > 0 && !controller.view().status.readOnly) ||
      drawing.isDirty() ||
      pageSettle.drafts() > 0
    ) {
      event.preventDefault();
      quitHold.request(exitNow);
    }
  });

  // On macOS's first run the onboarding opens in place of the shelf.
  const onboardingShown = await onboarding.launch();

  startScreenshots();
  updater.start();

  // The packaged end-to-end build has no business reaching GitHub.
  if (e2eEnv("INSET_USER_DATA_DIR") === undefined) {
    automaticCheck.begin("now");
    updater.check();

    // Then every hour, quietly: an update it finds is offered the next time the shelf opens.
    // A check the updater is busy with skips the hour. An update still waiting for the shelf is
    // looked at again, so the next opening offers the latest release.
    setInterval(() => {
      if (checkStarts(updater.state())) {
        automaticCheck.begin("whenShelfOpens");
        updater.check();
      } else if (heldOffer.holds()) {
        // A refresh is a check: the update channel's select waits for it.
        updater.refresh(() => {
          updateRestChanged();

          if (openedDuringRefresh && shelf.isVisible()) {
            openedDuringRefresh = false;
            offerHeldUpdate();
          }
        });
        updateRestChanged();
      }
    }, UPDATE_CHECK_INTERVAL_MS);
  }

  e2eLog("launch");

  // Like any app's window, the shelf opens when the app starts.
  if (!onboardingShown) {
    await showShelf();
  }
};

const startOrExit = async (): Promise<void> => {
  try {
    await start();
  } catch (error) {
    dialog.showErrorBox(
      `${PRODUCT_NAME} couldn’t start`,
      `${errorMessage(error)}\n\nOpen ${PRODUCT_NAME} again.`
    );
    app.exit(1);
  }
};

// The instance lock is keyed by userData, so the path must be final before it is taken.
app.setPath(
  "userData",
  e2eEnv("INSET_USER_DATA_DIR") ??
    path.join(app.getPath("appData"), PRODUCT_NAME)
);

if (app.requestSingleInstanceLock()) {
  if (process.platform === "win32") {
    app.setAppUserModelId(APP_ID);
  }

  registerInsetScheme();
  app.on("window-all-closed", () => {
    // A tray utility keeps running without windows.
  });
  void startOrExit();
} else {
  app.exit(0);
}
