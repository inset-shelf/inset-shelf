import { randomUUID } from "node:crypto";
import { access, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import {
  detailOps,
  hasDetails,
  mergeDescription,
} from "@shared/capture-details";
import type { CaptureDetails } from "@shared/capture-details";
import {
  archiveContract,
  ATTACHMENTS_MAX,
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
  AddMenuShortcuts,
  AttachResult,
  ComposerAttachment,
  NoteResult,
  NoteSection,
  CaptureCommand,
  CaptureDraft,
  CaptureSubmitResult,
  CaptureView,
  ArchiveView,
  ChangelogView,
  NoticeTone,
  Permission,
  PickerView,
  SectionSummary,
  ShelfCommand,
} from "@shared/contracts";
import { openedMarks } from "@shared/drawing-scene";
import type { Rect } from "@shared/geometry";
import { insetUrl } from "@shared/inset-url";
import {
  bindingText,
  changeShortcut,
  GLOBAL_SHORTCUT_IDS,
  resetShortcut,
  resolveShortcuts,
  SHORTCUTS,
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
import { effectiveUpdateChannel } from "@shared/settings";
import type { IconPlace, SettingsView } from "@shared/settings";
import {
  archivedItems,
  isArchived,
  ItemIdSchema,
  resolveSectionId,
  SectionIdSchema,
  sectionNamed,
  TEXT_MAX,
  itemText,
} from "@shared/shelf";
import type {
  ItemContext,
  ItemId,
  MainOp,
  SectionId,
  ShelfItem,
  WindowRef,
} from "@shared/shelf";
import {
  allowDevAppLinks,
  desktopLink,
  isAppLink,
  isPageAddress,
  openingApp,
} from "@shared/web-source";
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

import { ADDED_FILE_MAX_BYTES, classifyAddedFile } from "./added-file";
import { appMenuTemplate, HELP_URL, PRIVACY_URL } from "./app-menu";
import { createArchiveWindow } from "./archive-window";
import {
  createAutomaticUpdateCheck,
  createHeldUpdateOffer,
  UPDATE_CHECK_INTERVAL_MS,
  updatePromptText,
} from "./automatic-update-check";
import { nextStash, stashedDraft } from "./capture-stash";
import type { CaptureStash, PageDraft } from "./capture-stash";
import { createCaptureWindow } from "./capture-window";
import { createChangelogWindow } from "./changelog-window";
import { gatedLookups } from "./chat-lookups";
import { ClipboardChangedError } from "./clipboard-changed";
import {
  clipboardContent,
  holdsAgainIn,
  readableClipboard,
  sameClipboard,
} from "./clipboard-match";
import { readUnconcealed } from "./clipboard-privacy";
import { createSequenceReader, sequenceCommand } from "./clipboard-sequence";
import { chatGptThreadLink } from "./codex-threads";
import { createCopyCommands } from "./copy-commands";
import { createCopyGate } from "./copy-gate";
import type { ClipboardContents } from "./copy-gate";
import { copySource } from "./copy-source";
import { createDrawingSaves } from "./drawing-save";
import { createDrawingWindow } from "./drawing-window";
import { e2eEnv, e2eLog } from "./e2e-log";
import { exportFileName } from "./export-name";
import { createDragStaging, exportImage } from "./exports";
import { frontWindow, frontWindowId } from "./front-window";
import { createGlobalShortcuts } from "./global-shortcuts";
import { serveContract } from "./ipc-kit";
import { createKeyMonitor } from "./key-monitor";
import {
  answerMenuKeys,
  createMenuOpenTracker,
  holdMenuBarKeys,
} from "./menu-open";
import { createOnboardingWindow } from "./onboarding-window";
import { openApp, openAppAt } from "./open-app";
import { createPageSettle, followPage } from "./page-settle";
import { createPendingShots } from "./pending-shots";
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
import { handleInsetProtocol, registerInsetScheme } from "./protocol";
import {
  createQuitHold,
  drawingMarks,
  NATIVE_ANSWERS,
  nativeDialog,
  withinWait,
} from "./quit-hold";
import { causeText, FsErrorSchema } from "./save-error";
import { createScreenshotWatcher } from "./screenshot-watcher";
import { createScreenshotWindow } from "./screenshot-window";
import { captureSelection } from "./selection";
import type { CopiedSelection, SelectionResult } from "./selection";
import { openSettingsStore } from "./settings-store";
import { createSettingsWindow } from "./settings-window";
import { createShelfController } from "./shelf-controller";
import {
  osMajor,
  SHELF_PERMISSIONS,
  SHELF_HANDOFF,
  SHELF_TAGLINE,
} from "./shelf-onboarding";
import { failNextWrite, nodeStoreFs, openShelfStore } from "./shelf-store";
import type { WriteResult } from "./shelf-store";
import {
  removeShelfExamples,
  CHECKLIST_TITLE,
  checklistDoneText,
  HOME_PAGE,
  SHELF_TASK_IDS,
  shelfExamples,
  shelfHints,
  shelfSpotlight,
  shelfTasks,
} from "./shelf-tutorial";
import { shelfReleaseNotes, WHATS_NEW_TITLE } from "./shelf-whats-new";
import { createShelfWindow } from "./shelf-window";
import { t3ThreadTitle } from "./t3-threads";
import { screenshotTaker } from "./take-screenshot";
import type { ScreenshotResult } from "./take-screenshot";
import { createToastWindow } from "./toast-window";
import { createTray } from "./tray";
import type { ShelfTray } from "./tray";
import type { TrayAction } from "./tray-menu";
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
import { createWindowLinker } from "./window-links";
import {
  appOrigin,
  pageUrl,
  preloadPath,
  rendererRoot,
  hardenEveryWebContents,
  secureSession,
} from "./window-security";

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

const delay = async (ms: number): Promise<void> => {
  await sleep(ms);
};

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

/** A common disk problem reads as its sentence (Round 7); anything else in its own words. */
const errorMessage = (cause: unknown): string =>
  causeText(
    FsErrorSchema.safeParse(cause).data?.code ?? null,
    cause instanceof Error ? cause.message : "Unknown error"
  );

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

/** What Double Shift tells the user when the clipboard didn't go as planned, or null. */
const selectionProblem = (result: SelectionResult): string | null => {
  if (result.kind === "unverified") {
    if (result.which === "original") {
      return "Inset couldn't check the clipboard for passwords, so it left it alone and copied nothing. Try again in a moment.";
    }

    return result.restored
      ? "Inset couldn't check that selection for passwords, so it wasn’t captured."
      : "Inset couldn't check that selection for passwords, so it wasn’t captured. The clipboard couldn’t be put back, so it may still hold the selection.";
  }

  if (result.kind === "concealed") {
    if (result.which === "original") {
      return "The clipboard holds something marked private, such as a password, so Inset left it alone and copied nothing. Try again once it has cleared.";
    }

    return result.restored
      ? "That selection is marked private, such as a password, so it wasn’t captured."
      : "That selection is marked private, such as a password, so it wasn’t captured. The clipboard couldn’t be put back, so it may still hold the private selection.";
  }

  if (result.kind === "moved") {
    return "You switched to another window before Inset could copy the selection, so it copied nothing. Try again.";
  }

  if (result.unchecked) {
    return "Another app kept the clipboard busy, so Inset couldn't check it was put back after copying your selection.";
  }

  if (!result.restored) {
    return result.kind === "busy"
      ? "Another app kept the clipboard busy, so your selection wasn't copied and the clipboard couldn't be put back."
      : "The clipboard could not be put back after copying your selection.";
  }

  return result.kind === "busy"
    ? "Another app was using the clipboard, so your selection wasn't copied. Try again."
    : null;
};

const excerpt = (text: string): string => {
  const line = text.replaceAll(/\s+/gu, " ").trim();

  return line.length > TOAST_EXCERPT
    ? `${line.slice(0, TOAST_EXCERPT - 1)}…`
    : line;
};

/** Electron reads an empty clipboard (or one it can't open) as one item with no formats: that is nothing to keep. */
const withFormats = (
  items: readonly ClipboardItem[]
): readonly ClipboardItem[] => items.filter((item) => item.types.length > 0);

const readClipboard = async (): Promise<readonly ClipboardItem[]> =>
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
    return { html: "", source: "", text: "" };
  }

  const { contents } = read;

  const { html, text } = await clipboardContent(contents);

  const source = await copySource(
    contents.map((entry) => ({
      getType: async (type: string) =>
        await Promise.resolve(entry[type] ?? new Blob([])),
      types: Object.keys(entry),
    }))
  ).catch(() => "");

  return { html, source, text };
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
    chatGptLink: chatGptThreadLink,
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

/** The note a new window link starts as: the windows' titles, which the user can then edit. */
const linkText = (windows: readonly WindowRef[]): string =>
  windows.map((window) => window.title ?? window.app ?? "Window").join(" · ");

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
 * else its app brought forward. Every target was read by main when the
 * window was linked, never sent by a page, and is checked again here.
 */
const reopenWindow = (window: WindowRef): void => {
  if (window.url !== null && /^https?:\/\//u.test(window.url)) {
    void shell.openExternal(window.url);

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

/**
 * The addresses an item may open: the page it came from, the links copied
 * with it, and, for a link written in a Markdown note, any address that
 * appears in its own words.
 */
const itemAddresses = (
  item: ShelfItem | undefined,
  asked?: string
): readonly string[] => {
  if (item === undefined) {
    return [];
  }

  const page = item.context?.url ?? null;

  if (item.kind !== "text") {
    return page === null ? [] : [page];
  }

  const written =
    asked !== undefined && item.text.includes(asked) ? [asked] : [];

  return [
    ...(page === null ? [] : [page]),
    ...item.links.map((link) => link.url),
    ...written,
  ];
};

const pad = (value: number): string => String(value).padStart(2, "0");

/** Named like the system names its own: "Screenshot 2026-10-23 at 21.03.46.png" on macOS, "Screenshot 2026-10-23 210346.png" on Windows. */
const screenshotFileName = (when: Date): string => {
  const day = `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}`;
  const time = [when.getHours(), when.getMinutes(), when.getSeconds()].map(pad);

  return isMac
    ? `Screenshot ${day} at ${time.join(".")}.png`
    : `Screenshot ${day} ${time.join("")}.png`;
};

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

const exists = async (file: string): Promise<boolean> => {
  try {
    await access(file);

    return true;
  } catch {
    return false;
  }
};

/** Shows the picture the clipboard gave for a Windows snip and asks whether it is the one just taken. */
const confirmSnip = async (png: Uint8Array): Promise<boolean> => {
  const picture = nativeImage.createFromBuffer(Buffer.from(png));

  if (picture.isEmpty()) {
    return false;
  }

  const { width } = picture.getSize();

  const { response } = await dialog.showMessageBox({
    buttons: ["Save", "Discard"],
    cancelId: 1,
    defaultId: 0,
    detail:
      "The clipboard changed while the snip was open. Save this picture only if it is the one you just snipped.",
    icon: width > 400 ? picture.resize({ width: 400 }) : picture,
    message: "Save this screenshot?",
    noLink: true,
    type: "question",
  });

  return response === 0;
};

/** What the snip gave, or null: Windows hands it over by the clipboard, where another copy made meanwhile looks the same, so the user confirms it. */
const keepConfirmed = async (
  taken: ScreenshotResult
): Promise<ScreenshotResult> =>
  taken.png !== null &&
  process.platform === "win32" &&
  !(await confirmSnip(taken.png))
    ? { png: null, problem: "" }
    : taken;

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

  return {
    attachment: {
      heightPx: height,
      id: randomUUID(),
      thumbUrl: thumb.toDataURL(),
      widthPx: width,
    },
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
        held: () => menus.isOpen(contents),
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

  // Read before the stores below create their files: an install from before the onboarding existed.
  const ranBefore =
    (await exists(path.join(dataDir, "shelf.json"))) ||
    (await exists(path.join(dataDir, "settings.json")));

  const store = await openShelfStore(dataDir, {
    fs:
      e2eEnv("INSET_FAIL_NEXT_WRITE") === "1"
        ? failNextWrite(nodeStoreFs)
        : nodeStoreFs,
    newSectionId: () => SectionIdSchema.parse(randomUUID()),
    now: () => new Date(),
  });

  const settings = await openSettingsStore(dataDir, nodeStoreFs);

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
      floatOnTop: true,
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

  /**
   * The in-app tutorial (src/main/tutorial/): the Getting started checklist,
   * one-time hints and the walkthrough, on macOS and Windows alike.
   */
  const tutorial = createTutorial({
    examples: {
      exists: (id) => {
        const parsed = ItemIdSchema.safeParse(id);

        return parsed.success && controller.item(parsed.data) !== undefined;
      },
      remove: async (ids) =>
        await removeShelfExamples(ids, {
          has: (id) => controller.item(id) !== undefined,
          remove: (id) => {
            controller.apply({ id, type: "remove" });
          },
          saved: async () => {
            const written = await controller.persisted(
              controller.snapshot().rev
            );

            return written.ok;
          },
        }),
      seed: () =>
        shelfExamples(isMac, currentShortcuts()).flatMap((example) => {
          const id = controller.apply({
            context: example.context,
            html: null,
            text: example.text,
            type: "addText",
            via: "typed",
          });

          return id === null ? [] : [id];
        }),
    },
    firstRun: async () => await Promise.resolve(!ranBefore),
    hints: () => shelfHints(isMac, currentShortcuts()),
    home: HOME_PAGE,
    onChange: () => {
      emitTutorial();
    },
    onHintShown: (hint) => {
      // The card goes on its own after a few seconds: it stays while its hint is read.
      if (hint.page === "screenshot") {
        holdScreenshotCard();
      }
    },
    pageVisible: (page) => pageVisible(page),
    spotlight: shelfSpotlight(isMac),
    store: createTutorialStore(
      path.join(dataDir, "tutorial.json"),
      nodeStoreFs
    ),
    doneText: checklistDoneText(isMac),
    tasks: () => shelfTasks(isMac, currentShortcuts()),
    title: CHECKLIST_TITLE,
    whatsNew: {
      current: app.getVersion(),
      releases: shelfReleaseNotes(isMac),
      title: WHATS_NEW_TITLE,
    },
    warn: (message) => {
      console.warn(message);
    },
  });

  await tutorial.load();

  const staging = createDragStaging(app.getPath("temp"));

  staging.clear();

  let tray: ShelfTray | null = null;

  const refreshTray = (): void => {
    tray?.refresh();
  };

  const shelf = createShelfWindow({
    preload: preloadPath("shelf"),
    url: pageUrl("shelf"),
  });

  menus.watch(shelf.webContents, shelf.dialogParent);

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

  /**
   * Docks to the window in front, read before the shelf takes any focus.
   * After a capture or a drawing, Inset's own window is in front: the shelf
   * goes back beside the window it was docked to.
   */
  const showShelf = async (
    options: { readonly dock?: boolean; readonly offerUpdate?: boolean } = {}
  ): Promise<void> => {
    const offersUpdate = options.offerUpdate ?? true;

    // From the notification area, the window in front is a part of the taskbar.
    if (options.dock === false) {
      shelf.show(null);

      if (offersUpdate) {
        offerHeldUpdate();
      }

      return;
    }

    const front = await frontWindow();

    if (front.bounds !== null) {
      lastTarget = front.bounds;
    }

    shelf.show(front.own ? lastTarget : front.bounds);

    if (offersUpdate) {
      offerHeldUpdate();
    }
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
    preload: preloadPath("toast"),
    url: pageUrl("toast"),
  });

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
    releases: releasesBetween(
      shelfReleaseNotes(isMac),
      "0.0.0",
      app.getVersion()
    ).map(({ changes, version }) => ({ changes, version })),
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

  const captureWindow = createCaptureWindow({
    hasOtherVisibleWindow: () =>
      hasOtherVisibleWindow(captureContents ?? undefined),
    preload: preloadPath("capture"),
    url: pageUrl("capture"),
  });

  captureContents = captureWindow.webContents;
  menus.watch(captureWindow.webContents, captureWindow.dialogParent);

  // The newest screenshot, held in memory for its card: the file may be moved or deleted meanwhile.
  let shot: {
    readonly seq: number;
    readonly token: string;
    readonly image: NativeImage;
    readonly png: Uint8Array;
    readonly file: string | null;
  } | null = null;

  let shotSeq = 0;

  // Until when a screenshot taken from Quick Capture is still being saved: its file, on Windows, is no card.
  let cardsHeldUntil = 0;

  const screenshots = createScreenshotWatcher((image, file) => {
    if (
      !settings.current().screenshotCards ||
      Date.now() < cardsHeldUntil ||
      screenshotCard.isCaptioned()
    ) {
      return;
    }

    shotSeq += 1;
    shot = {
      file,
      image,
      png: image.toPNG(),
      seq: shotSeq,
      token: randomUUID().replaceAll("-", ""),
    };

    const { height, width } = image.getSize();

    screenshotCard.show(
      {
        ...captureSections(),
        heightPx: height,
        imageUrl: insetUrl.shot(shot.token),
        seq: shotSeq,
        shortcuts: addMenuShortcuts(),
        widthPx: width,
      },
      shelf.bounds()
    );
    e2eLog("screenshotShown");
  }, clipboardSequence.read);

  handleInsetProtocol({
    // Only images are shown in the shelf; other attached files are never served to a page.
    attachmentFile: (file) =>
      file.endsWith(".png") ? store.attachmentPath(file) : null,
    shot: (token) => (shot !== null && shot.token === token ? shot.png : null),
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

  // Set once the shelf's IPC server exists; a toast in the shelf, or the native one while it is hidden.
  let notify: (message: string, tone?: NoticeTone) => void = (
    message,
    tone = "done"
  ) => {
    toast.show(message, tone);
  };

  const keyMonitor = createKeyMonitor();

  let capturingSelection = false;

  // Set once the shelf's IPC server exists; menus built before then only reach it later.
  let sendCommand: ((command: ShelfCommand) => void) | null = null;

  // Likewise for the capture page's server.
  let sendCaptureCommand: ((command: CaptureCommand) => void) | null = null;

  interface CapturedSelection {
    readonly context: ItemContext | null;
    readonly html: string | null;
    readonly text: string;
  }

  let pendingCapture: {
    readonly seq: number;
    readonly selection: CapturedSelection | null;
    /** Opened from the stash: its Save or Dismiss ends the stash, and its next action replaces it. */
    readonly fromStash: boolean;
    readonly draft: CaptureDraft | undefined;
    readonly error: string | undefined;
  } | null = null;

  let captureSeq = 0;

  // The draft an attach, drawing, link or screenshot hid; the next open with no new selection brings it back.
  let captureStash: CaptureStash<CapturedSelection> | null = null;

  // Screenshots and pasted pictures waiting beside a note, in Quick Capture and in the shelf's note field.
  const captureShots = createPendingShots<NativeImage>();
  const shelfShots = createPendingShots<NativeImage>();

  /** The pictures a page names, as main holds them; ones it no longer has are left out. */
  const captureAttachments = (
    ids: readonly string[] | undefined
  ): readonly ComposerAttachment[] =>
    (ids ?? []).flatMap((id) => {
      const waiting = captureShots.get(id);

      return waiting === undefined ? [] : [waiting.attachment];
    });

  const captureViewFor = (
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
  });

  /** A new selection opens on its own; with none, the stashed draft comes back (and its section with it). */
  const openCapture = (
    selection: CapturedSelection | null,
    error?: string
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

    const stash = selection === null ? captureStash : null;
    pendingCapture = {
      draft: stash === null ? undefined : stashedDraft(stash),
      error,
      fromStash: stash !== null,
      selection: stash?.selection ?? selection,
      seq: captureSeq,
    };

    captureWindow.show(captureViewFor(pendingCapture));
    e2eLog("captureShown");
  };

  /** Puts the page's draft aside before an action hides it; true when the stash now holds it. */
  const stashDraft = (draft: PageDraft): boolean => {
    if (pendingCapture === null) {
      return false;
    }

    const before = captureStash;

    captureStash = nextStash(captureStash, {
      attachments: captureAttachments(draft.attachments),
      draft,
      fromStash: pendingCapture.fromStash,
      selection: pendingCapture.selection,
    });

    return captureStash !== null && captureStash !== before;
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
    if (
      pendingCapture === null ||
      !captureWindow.isVisible() ||
      !captureWindow.hasDraft()
    ) {
      return true;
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

    if (reply === null || pendingCapture?.seq !== seq) {
      return false;
    }

    stashDraft(reply.draft);

    return true;
  };

  /** A save or dismiss of the capture holding the stash ends it; a stash waiting behind a selection stays. */
  const endCapture = (): void => {
    if (pendingCapture?.fromStash === true) {
      captureStash = null;
    }

    pendingCapture = null;
    // Pictures only a closed capture held are let go; a stash still waiting keeps its own.
    captureShots.retain(
      (captureStash?.attachments ?? []).map((attachment) => attachment.id)
    );
  };

  /** Saves a picture as an image item: pasted into Quick Capture, or taken from it. */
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
      context: null,
      image: { file, heightPx: height, pixelsPerDip: 1, widthPx: width },
      note,
      pins: [],
      sectionId,
      source: null,
      type: "addImage",
      via,
    });

    if (id !== null) {
      e2eLog("itemAdded", { itemId: id, kind: "image", via });
    }

    return id;
  };

  const takeScreenshots = screenshotTaker(clipboardSequence.read);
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

    toast.show(message, "failed");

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

      const { png, problem } = await keepConfirmed(
        await takeScreenshots.take()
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
        toast.show(problem, "failed");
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

      toast.show(message, "failed");

      return { message, ok: false };
    }

    if (shelfWasVisible) {
      controller.focus(saved);
    } else {
      toast.show(`Saved to ${sectionNameFor(undefined)}`, "done", saved);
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

    const stash = stashDraft(draft) ? captureStash : null;
    const { image, problem } = await shootPicture();

    if (image === null) {
      reopenAfterShot(stash, problem);

      return { message: problem, ok: false };
    }

    const taken = pendingShot(image, "screenshot");

    captureShots.add(taken);
    // Put aside again, now with the picture.
    captureStash = nextStash(captureStash, {
      attachments: [...waiting, taken.attachment],
      draft,
      fromStash: asking.fromStash,
      selection: asking.selection,
    });

    // A capture someone opened meanwhile stays; the picture waits in the stash for the next open.
    if (!captureWindow.isVisible()) {
      openCapture(null);
    }

    return { ok: true };
  };

  /** Take Screenshot in the shelf's note field: the picture waits beside the note in the field. */
  const shootIntoShelf = async (): Promise<AttachResult> => {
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
   * Saves a composed note: its pictures, the first carrying the words and details as its caption, or the
   * words alone as a note. Null when nothing was added.
   */
  const saveComposed = async ({
    details,
    shots,
    sectionId,
    text,
    via,
  }: {
    readonly details: CaptureDetails;
    readonly shots: readonly PendingShot<NativeImage>[];
    readonly sectionId: SectionId | undefined;
    readonly text: string;
    readonly via: "typed" | "selection";
  }): Promise<ItemId | null> => {
    const note = text.trim().slice(0, TEXT_MAX);

    if (shots.length === 0) {
      if (note === "") {
        return null;
      }

      const id = controller.apply({
        context: null,
        html: null,
        sectionId,
        text: note,
        type: "addText",
        via,
      });

      if (id !== null) {
        for (const op of detailOps(id, details, randomUUID)) {
          controller.apply(op);
        }

        e2eLog("itemAdded", { itemId: id, kind: "text", via });
      }

      return id;
    }

    let first: ItemId | null = null;

    for (const [index, picture] of shots.entries()) {
      // oxlint-disable-next-line no-await-in-loop -- in order, so the pictures keep the order they were taken in.
      const id = await saveImageItem({
        image: picture.image,
        note: index === 0 && note !== "" ? note : undefined,
        sectionId,
        via: picture.via,
      });

      if (index === 0 && id !== null) {
        first = id;

        for (const op of detailOps(id, details, randomUUID)) {
          controller.apply(op);
        }
      }
    }

    return first;
  };

  const onDoubleTap = async (): Promise<void> => {
    e2eLog("doubleTap");

    if (capturingSelection) {
      return;
    }

    if (captureWindow.isFocused()) {
      pendingCapture = null;
      captureWindow.hide({ returnFocus: true });

      return;
    }

    if (screenshotCard.isFocused()) {
      return;
    }

    // Inside the shelf, double Shift only hides it: copying would capture Inset's own text.
    if (shelf.isFocused()) {
      shelf.hide();

      return;
    }

    if (!selectionCapture) {
      openCapture(null);

      return;
    }

    capturingSelection = true;

    try {
      const capture = captureSelection({
        clear: () => {
          gate.clearForSelection();
        },
        copy: keyMonitor.copy,
        content: clipboardContent,
        front: frontWindowId,
        unchanged: stillHolds,
        holds: holdsAgainIn,
        readSelection,
        restore: gate.restore,
        snapshot: snapshotClipboard,
        now: () => performance.now(),
        readable: readableClipboard,
        same: sameClipboard,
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

      const result = await capture;

      e2eLog("selection", {
        busy: result.kind === "busy",
        restored: result.restored,
        text: result.kind === "text" ? result.text : "",
        unchecked: result.unchecked,
      });

      const problem = selectionProblem(result);

      if (
        result.kind === "concealed" ||
        result.kind === "unverified" ||
        result.kind === "moved"
      ) {
        // A toast or notice, as the shelf is usually hidden; no banner to go stale in it.
        controller.setStatus({ problem: null });

        if (problem !== null) {
          notify(problem, "failed");
        }

        return;
      }

      if (problem !== null) {
        controller.setStatus({ problem });
      }

      if (result.kind === "busy") {
        return;
      }

      if (result.kind === "none") {
        openCapture(null);

        return;
      }

      const { context } = await front;

      if (!(await stashOpenDraft())) {
        // The open capture keeps its draft; it comes forward instead of being replaced.
        captureWindow.focus();

        return;
      }

      openCapture({
        context,
        html: result.html,
        text: result.text,
      });
    } finally {
      capturingSelection = false;
    }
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
      captureSelection: () => {
        e2eLog("captureKeys");
        void (async () => {
          await keyMonitor.released(1000);
          await onDoubleTap();
        })();
      },
      toggleShelf: () => {
        e2eLog("toggleKeys");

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

    const taken = GLOBAL_SHORTCUT_IDS.flatMap((id) => {
      const keys = change.keys[id];

      return keys !== null &&
        keys !== before[id] &&
        tapOf(keys) === null &&
        !globalKeys.available(keys)
        ? [keys]
        : [];
    }).at(0);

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
    shortcutsChanged();
    e2eLog("shortcutsChanged", { keys: currentShortcuts() });

    return { ok: true };
  };

  let keysRunning = false;

  /** Double Shift starts once Accessibility is granted. */
  const startKeys = (): void => {
    if (keysRunning || !permissions.granted("accessibility")) {
      return;
    }

    keysRunning = keyMonitor.start();
    controller.setStatus({ keys: keyPermission(keysRunning, true) });

    if (keysRunning) {
      e2eLog("keysReady");
    }
  };

  /** Reads one added file into an operation, or says why it can't be added. */
  const prepareFile = async (
    filePath: string
  ): Promise<MainOp | { readonly problem: string }> => {
    const added = classifyAddedFile(filePath);

    try {
      const info = await stat(filePath);

      if (!info.isFile()) {
        return { problem: `${added.name} is a folder, not a file.` };
      }

      if (info.size > ADDED_FILE_MAX_BYTES) {
        return { problem: `${added.name} is larger than 200 MB.` };
      }

      const image =
        added.kind === "image" ? nativeImage.createFromPath(filePath) : null;

      if (image !== null && !image.isEmpty()) {
        const { height, width } = image.getSize();

        return {
          context: null,
          image: {
            file: await store.writeAttachment(image.toPNG()),
            heightPx: height,
            pixelsPerDip: 1,
            widthPx: width,
          },
          pins: [],
          source: null,
          type: "addImage",
          via: "paste",
        };
      }

      return {
        context: null,
        file: {
          bytes: info.size,
          name: added.name,
          stored: await store.copyAttachment(filePath, added.extension),
        },
        type: "addFile",
      };
    } catch {
      return { problem: `${added.name} couldn’t be read.` };
    }
  };

  /** Adds files in the order given and reports the last added item alongside the result. */
  const addFilePaths = async (
    paths: readonly string[]
  ): Promise<{
    readonly lastId: ItemId | null;
    readonly result: ActionResult;
  }> => {
    // A file dragged out of the shelf and dropped back in is already there.
    const outside = paths.filter(
      (filePath) => isLocalAbsolutePath(filePath) && !staging.contains(filePath)
    );

    const prepared = await Promise.all(outside.map(prepareFile));
    let lastId: ItemId | null = null;

    for (const op of prepared) {
      if (!("problem" in op)) {
        lastId = controller.apply(op) ?? lastId;
      }
    }

    if (lastId !== null) {
      e2eLog("itemAdded", { itemId: lastId, kind: "file", via: "added" });
    }

    const problems = prepared.flatMap((op) =>
      "problem" in op ? [op.problem] : []
    );

    return {
      lastId,
      result:
        problems.length === 0
          ? { ok: true }
          : { message: problems.join(" "), ok: false },
    };
  };

  /** Adds files in the order given; the last one added is shown. */
  const addFiles = async (paths: readonly string[]): Promise<ActionResult> => {
    const { lastId, result } = await addFilePaths(paths);

    if (lastId !== null) {
      controller.focus(lastId);
    }

    return result;
  };

  /** Drags an image (with its pin drawn in) or a file out of a window as a named file. */
  const dragOut = async (id: ItemId, contents: WebContents): Promise<void> => {
    const item = controller.item(id);

    if (item?.kind === "file") {
      const stored = store.attachmentPath(item.file.stored);

      if (stored !== null) {
        try {
          const file = staging.copy(id, item.file.name, stored);

          contents.startDrag({
            file,
            icon: await app.getFileIcon(file, { size: "normal" }),
          });
        } catch (error) {
          console.warn("Could not stage the dragged file.", error);
        }
      }

      return;
    }

    const file =
      item?.kind === "image" ? store.attachmentPath(item.image.file) : null;

    const exported =
      item?.kind === "image" && file !== null ? exportImage(item, file) : null;

    if (item?.kind === "image" && exported !== null) {
      contents.startDrag({
        file: staging.write(id, exportFileName(item.note), exported.png),
        icon: exported.image.resize({ width: 128 }),
      });
    }
  };

  /** True when files were chosen, false on a cancel. */
  const pickFiles = async (): Promise<boolean> => {
    const openOptions: OpenDialogOptions = {
      properties: ["openFile", "multiSelections"],
      title: "Attach Files",
    };

    const picked = await (shelf.isVisible()
      ? dialog.showOpenDialog(shelf.dialogParent, openOptions)
      : dialog.showOpenDialog(openOptions));

    if (picked.canceled || picked.filePaths.length === 0) {
      return false;
    }

    const { lastId, result } = await addFilePaths(picked.filePaths);

    if (lastId !== null && shelf.isVisible()) {
      controller.focus(lastId);
    }

    if (result.ok) {
      const count = picked.filePaths.length;
      const message = count === 1 ? "Added 1 file" : `Added ${count} files`;

      if (shelf.isVisible()) {
        notify(message);
      } else {
        toast.show(message, "done", lastId ?? undefined);
      }
    } else if (shelf.isVisible()) {
      controller.setStatus({ problem: result.message });
    } else {
      toast.show(result.message, "failed");
    }

    return true;
  };

  const copies = createCopyCommands({
    exportImage: (item) => {
      const file = store.attachmentPath(item.image.file);
      const exported = file === null ? null : exportImage(item, file);

      return exported === null
        ? null
        : { png: exported.png, widthPx: exported.image.getSize().width };
    },
    gate,
    mac: isMac,
    onCopied: (ids, kind) => {
      tutorial.complete(SHELF_TASK_IDS.checkOrCopy);

      // Checked off as the items are now: one checked off while the copy waited stays checked. Archived items stay untouched.
      if (settings.current().markDoneOnCopy) {
        for (const id of ids) {
          const item = controller.item(id);

          if (item !== undefined && !isArchived(item) && !item.done) {
            controller.apply({ id, type: "toggleDone" });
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
          : { itemId: first.id, kind: first.kind }
      );
    },
    stageFile: (item) => {
      const stored = store.attachmentPath(item.file.stored);

      if (stored === null) {
        return null;
      }

      try {
        return staging.copy(item.id, item.file.name, stored);
      } catch (error) {
        console.warn("Could not stage the file to copy.", error);

        return null;
      }
    },
  });

  // The window-link picker: New Window Link… makes a note, Link Window… adds to an item.
  const picker = createPickerWindow({
    handOff: focusShelf,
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

  let pickerTarget: ItemId | null = null;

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
      const candidates = await linker.list();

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

  const openPicker = (target: ItemId | null): void => {
    const item = target === null ? undefined : controller.item(target);

    pickerTarget = item === undefined ? null : item.id;
    setPickerView({
      linking: false,
      seq: pickerView.seq + 1,
      state: { kind: "loading" },
      target:
        item === undefined
          ? { kind: "new" }
          : { kind: "item", label: excerpt(itemText(item)) },
    });
    picker.open();
    void listWindows();
  };

  const chooseWindows = async (
    ids: readonly string[]
  ): Promise<ActionResult> => {
    setPickerView({ linking: true });

    try {
      const windows = await linker.capture(ids);

      if (windows.length === 0) {
        setPickerView({ linking: false });

        return {
          message: "Those windows are gone. Refresh the list and pick again.",
          ok: false,
        };
      }

      const target =
        pickerTarget === null ? undefined : controller.item(pickerTarget);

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
          e2eLog("itemAdded", { itemId: id, kind: "text", via: "windowLink" });
          controller.focus(id, true);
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

  /**
   * Shows the shelf with the saved image; when Copy and Save could not copy,
   * it says why there. `saving`: a new drawing copied before it reached the
   * disk, which says so if it never does.
   */
  const showSaved = async (
    copied: ActionResult | null,
    saving: Promise<WriteResult> | null = null
  ): Promise<void> => {
    await showShelf();

    if (copied !== null && !copied.ok) {
      notify(copied.message, "failed");

      return;
    }

    const saved = await saving;

    if (saved !== null && !saved.ok) {
      notify(`Copied, but not saved to disk. ${saved.message}`, "failed");
    }
  };

  const drawingSaves = createDrawingSaves({
    added: (id, via) => {
      e2eLog("itemAdded", { itemId: id, kind: "image", via });
      controller.focus(id);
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
    store,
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
    flush: controller.flush,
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
        drawingError: marks.error,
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

  const onboarding = createOnboarding({
    appName: PRODUCT_NAME,
    checks: permissions,
    mac: isMac,
    handOff: SHELF_HANDOFF,
    onClosed: (how) => {
      // Done hands over to the shelf; the first run's Not now brings it up too, as it opened in its place.
      if (how !== "skipped" || !shelf.isVisible()) {
        void (async () => {
          await showShelf();

          if (how === "showAround") {
            // oxlint-disable-next-line no-use-before-define -- the tutorial is made after the windows it hints in.
            tutorial.showMeAround();
          }
        })();
      }
    },
    onEnded: () => {
      // oxlint-disable-next-line no-use-before-define -- it reads whether the onboarding is over.
      startScreenshots();
    },
    onView: (view) => {
      showOnboardingView(view);
    },
    osMajor: macVersion,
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
    ranBefore: async () => await Promise.resolve(ranBefore),
    relaunch: () => {
      app.relaunch();
    },
    setTimer,
    store: createOnboardingStore(
      path.join(dataDir, "onboarding.json"),
      nodeStoreFs
    ),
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
    {
      allow: onboarding.allow,
      back: onboarding.back,
      finish: onboarding.finish,
      fitHeight: onboardingWindow.fitHeight,
      getView: onboarding.view,
      next: onboarding.next,
      reopen: () => {
        void onboarding.reopen();
      },
      skip: onboarding.skip,
      startDrag: appTile.drag,
    },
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

  const drawingServer = serveContract(
    drawingContract,
    {
      cancel: () => {
        drawing.close();
      },
      // The image the window opened on, whatever a save during a held quit has put on the shelf since.
      getImage: async () => await drawingSaves.image(),
      getTutorial: () => tutorial.view("drawing"),
      getView: () => drawing.view(),
      setDirty: (dirty) => {
        drawing.setDirty(dirty);
        drawingSaves.changed();
      },
      tutorial: (action) => {
        tutorial.act("drawing", action);
      },
      save: async (drawn) => {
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

    drawingSaves.open(null);
    drawing.open({ image: null, marks: [], pinMode: false });
  };

  /** Annotate on the picture the window already shows only brings it forward; other unsaved marks keep the window. True when the window is taken. */
  const drawingTaken = (id: ItemId): boolean => {
    if (!drawing.isDirty()) {
      return false;
    }

    if (drawingSaves.target() === id) {
      drawing.bringForward();
    } else {
      keepDrawing();
    }

    return true;
  };

  /** Opens an image item to draw on, with the marks a save kept beside it to edit again. */
  const openImage = async (id: ItemId, pinMode = false): Promise<void> => {
    const before = controller.item(id);

    if (before?.kind !== "image" || drawingTaken(id)) {
      return;
    }

    const opening = await drawingSaves.opening(before);
    const item = controller.item(id);

    // Anything can happen while the marks are read: the window and the item are checked again, as they are now.
    if (item?.kind !== "image" || drawingTaken(id)) {
      return;
    }

    if (
      item.image.file !== before.image.file ||
      item.scene?.file !== before.scene?.file
    ) {
      await openImage(id, pinMode);

      return;
    }

    const { picture } = opening;

    drawingSaves.open({ id, opening });
    e2eLog("drawingShown", { itemId: id });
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
      marks: openedMarks(opening.marks, item.pins, item.image.pixelsPerDip),
      pinMode,
    });
  };

  const openItemLink = ({
    id,
    url,
  }: {
    readonly id: ItemId;
    readonly url?: string;
  }): void => {
    const item = controller.item(id);
    const fromApp = openingApp(item?.context ?? null, isMac);

    // An item from a desktop app (ChatGPT, Claude…) opens there again, at its chat or page when the app has a link for it.
    if (url === undefined && fromApp !== null) {
      void openInApp(
        fromApp,
        item?.context ?? null,
        settings.current().chatLookups
      );

      return;
    }

    // Only the item's own page or a link in it opens, and only as a web page (http or https).
    const target =
      url === undefined
        ? (item?.context?.url ?? null)
        : itemAddresses(item, url).find((known) => known === url);

    if (target !== undefined && target !== null && isPageAddress(target)) {
      void shell.openExternal(target);
    }
  };

  const reopenItemWindows = ({
    id,
    windowId,
  }: {
    readonly id: ItemId;
    readonly windowId?: WindowRef["id"];
  }): void => {
    const windows = controller.item(id)?.windows ?? [];

    for (const window of windows) {
      if (windowId === undefined || window.id === windowId) {
        reopenWindow(window);
      }
    }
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
          staging.clear(op.id);
        }

        for (const id of emptied) {
          staging.clear(id);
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
      addFiles: async (paths) => await addFiles(paths),
      apply: (op) => {
        controller.apply(op);

        if (op.type === "toggleDone" && controller.item(op.id)?.done === true) {
          tutorial.complete(SHELF_TASK_IDS.checkOrCopy);
        }

        if (op.type === "remove") {
          staging.clear(op.id);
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
      linkWindows: (id) => {
        openPicker(id);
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
      getView: () => controller.view(),
      gettingStarted: () => {
        tutorial.showChecklist();
      },
      hide: () => {
        shelf.hide();
      },
      menuOpen: (open) => {
        menus.set(shelf.webContents, open);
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
      openImage: (id) => {
        void openImage(id);
      },
      openPins: (id) => {
        void openImage(id, true);
      },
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
        attachments,
        description,
        due,
        reveal,
        section,
        steps,
        text,
      }): Promise<NoteResult> => {
        const shots = shelfShots.take(attachments);
        const sectionId = noteSectionId(section);

        const id = await saveComposed({
          details: { description, due, steps },
          sectionId,
          shots,
          text,
          via: "typed",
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
      pasteImage: async (bytes) => {
        const image = nativeImage.createFromBuffer(Buffer.from(bytes));

        if (image.isEmpty()) {
          return {
            message: "The pasted data is not an image Inset can read.",
            ok: false,
          };
        }

        const { height, width } = image.getSize();
        const file = await store.writeAttachment(image.toPNG());

        const id = controller.apply({
          image: { file, heightPx: height, pixelsPerDip: 1, widthPx: width },
          pins: [],
          source: null,
          type: "addImage",
          via: "paste",
          context: null,
        });

        if (id !== null) {
          e2eLog("itemAdded", { itemId: id, kind: "image", via: "paste" });
          controller.focus(id);
        }

        return { ok: true };
      },
      setFloatOnTop,
      showMeAround: () => {
        tutorial.showMeAround();
      },
      whatsNew: () => {
        tutorial.showWhatsNew();
      },
      openChangelog: () => {
        changelogWindow.open();
      },
      startDrag: (id) => {
        void dragOut(id, shelf.webContents);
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

  /** The card's screenshot, when it is still the newest; null for an older card's request. */
  const currentShot = (seq: number) =>
    shot !== null && shot.seq === seq ? shot : null;

  /** Saves the card's screenshot to the shelf, in the requested or active section, and puts the card away. */
  const addShot = async (options: {
    readonly note?: string;
    readonly returnFocus: boolean;
    readonly sectionId?: SectionId;
    readonly seq: number;
  }): Promise<ItemId | null> => {
    const current = currentShot(options.seq);

    if (current === null) {
      return null;
    }

    shot = null;
    screenshotCard.hide({ returnFocus: options.returnFocus });

    const { height, width } = current.image.getSize();

    const { scaleFactor } = screen.getDisplayNearestPoint(
      screen.getCursorScreenPoint()
    );

    const id = controller.apply({
      context: null,
      image: {
        file: await store.writeAttachment(current.png),
        heightPx: height,
        pixelsPerDip: scaleFactor,
        widthPx: width,
      },
      note: options.note,
      pins: [],
      sectionId: options.sectionId,
      source: null,
      type: "addImage",
      via: "screenshot",
    });

    if (id !== null) {
      e2eLog("itemAdded", { itemId: id, kind: "image", via: "screenshot" });
      tutorial.complete(SHELF_TASK_IDS.screenshot);
    }

    return id;
  };

  const screenshotServer = serveContract(
    screenshotContract,
    {
      addToShelf: ({ note, section, seq }) => {
        void (async () => {
          const sectionId = noteSectionId(section);

          const id = await addShot({
            note,
            returnFocus: !shelf.isVisible(),
            sectionId,
            seq,
          });

          if (id === null) {
            return;
          }

          if (shelf.isVisible()) {
            controller.focus(id);
          }

          notify(`Saved to ${sectionNameFor(sectionId)}`);
        })();
      },
      annotate: ({ note, section, seq }) => {
        void (async () => {
          const sectionId = noteSectionId(section);

          const id = await addShot({
            note,
            returnFocus: false,
            sectionId,
            seq,
          });

          if (id === null) {
            return;
          }

          // An open drawing keeps its marks; the screenshot is only saved then.
          if (drawing.isVisible()) {
            notify(`Saved to ${sectionNameFor(sectionId)}`);

            return;
          }

          controller.focus(id);
          await openImage(id);
        })();
      },
      attachFiles: (seq) => {
        if (currentShot(seq) !== null) {
          shot = null;
          screenshotCard.hide({ returnFocus: false });
          void pickFiles();
        }
      },
      copy: (seq) => {
        const current = currentShot(seq);

        if (current === null) {
          return;
        }

        void (async () => {
          const copied = await copies.copyScreenshot(current.png);

          if (!copied.ok) {
            // The card stays, so the screenshot isn't lost.
            notify(copied.message, "failed");

            return;
          }

          if (shot === current) {
            shot = null;
            screenshotCard.hide({ returnFocus: true });
          }

          notify("Copied screenshot");
        })();
      },
      dismiss: (seq) => {
        if (currentShot(seq) !== null) {
          shot = null;
          screenshotCard.hide({ returnFocus: true });
        }
      },
      getTutorial: () => tutorial.view("screenshot"),
      getView: () => screenshotCard.view(),
      hold: (seq) => {
        if (currentShot(seq) !== null) {
          screenshotCard.hold();
        }
      },
      hover: screenshotCard.hover,
      menuOpen: (open) => {
        menus.set(screenshotCard.webContents, open);
      },
      newDrawing: (seq) => {
        if (currentShot(seq) !== null) {
          shot = null;
          screenshotCard.hide({ returnFocus: false });
          newDrawing();
        }
      },
      newWindowLink: (seq) => {
        if (currentShot(seq) !== null) {
          shot = null;
          screenshotCard.hide({ returnFocus: false });
          openPicker(null);
        }
      },
      openShelf: (seq) => {
        if (currentShot(seq) !== null) {
          shot = null;
          screenshotCard.hide({ returnFocus: false });
          void showShelf();
        }
      },
      tutorial: (action) => {
        tutorial.act("screenshot", action);
      },
      saveToDownloads: (seq) => {
        const current = currentShot(seq);

        if (current === null) {
          return;
        }

        shot = null;
        screenshotCard.hide({ returnFocus: true });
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
      startDrag: (seq) => {
        const current = currentShot(seq);

        if (current === null) {
          return;
        }

        const file =
          current.file ??
          staging.write(`screenshot-${seq}`, "Screenshot.png", current.png);

        screenshotCard.webContents.startDrag({
          file,
          icon: current.image.resize({ width: 128 }),
        });
      },
      captioned: (on) => {
        screenshotCard.captioned(on);
      },
      typing: (active) => {
        screenshotCard.typing(active);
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

    if (view === null) {
      shot = null;
    }
  });

  /** The shelf shows what was just added, or a notice names where it went. */
  const showAdded = (id: ItemId | null, sectionId: SectionId): void => {
    if (shelf.isVisible()) {
      if (id !== null) {
        controller.focus(id);
      }
    } else {
      toast.show(
        `Saved to ${sectionNameFor(sectionId)}`,
        "done",
        id ?? undefined
      );
    }
  };

  const submitCapture = async ({
    attachments = [],
    description,
    due,
    keepSelection,
    section,
    seq,
    steps,
    text,
  }: CaptureDetails & {
    readonly attachments?: readonly string[];
    readonly keepSelection: boolean;
    readonly section: NoteSection | null;
    readonly seq: number;
    readonly text: string;
  }): Promise<CaptureSubmitResult> => {
    if (pendingCapture?.seq !== seq) {
      return { message: "This capture is no longer active.", ok: false };
    }

    if (pendingCapture.selection !== null && keepSelection) {
      const { selection } = pendingCapture;
      const sectionId = noteSectionId(section);

      const id = controller.apply({
        context: selection.context,
        description: mergeDescription(text, description ?? ""),
        html: selection.html,
        sectionId,
        text: selection.text,
        type: "addText",
        via: "selection",
      });

      // The explicit Description already went into the merged one.
      if (id !== null) {
        for (const op of detailOps(id, { due, steps }, randomUUID)) {
          controller.apply(op);
        }
      }

      const shots = captureShots.take(attachments);

      endCapture();
      captureWindow.hide({ returnFocus: true });
      tutorial.complete(SHELF_TASK_IDS.doubleShift);

      if (id !== null) {
        e2eLog("itemAdded", { itemId: id, kind: "text", via: "selection" });
      }

      // Pictures taken beside a selection go to the same section, after it.
      await saveComposed({
        details: {},
        sectionId,
        shots,
        text: "",
        via: "selection",
      });

      showAdded(id, sectionId);

      return { ok: true };
    }

    // Words are saved as typed: "# Name" is a note like any other.
    const note = text.trim();

    if (note === "" && attachments.length === 0) {
      return { message: "", ok: false };
    }

    const shots = captureShots.take(attachments);

    if (note === "" && shots.length === 0) {
      return { message: "Those pictures are no longer here.", ok: false };
    }

    endCapture();
    captureWindow.hide({ returnFocus: true });

    const sectionId = noteSectionId(section);

    const id = await saveComposed({
      details: { description, due, steps },
      sectionId,
      shots,
      text: note,
      via: "typed",
    });

    showAdded(id, sectionId);

    return { ok: true };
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
      addFiles: async (paths) => {
        const { lastId, result } = await addFilePaths(paths);

        if (result.ok) {
          // Quick Capture stays open: what was typed, selected or detailed is not part of a dropped file.
          if (shelf.isVisible()) {
            if (lastId !== null) {
              controller.focus(lastId);
            }
          } else {
            const count = paths.length;

            toast.show(
              count === 1 ? "Added 1 file" : `Added ${count} files`,
              "done",
              lastId ?? undefined
            );
          }
        }

        return result;
      },
      attachFiles: ({ draft, seq }) => {
        if (pendingCapture?.seq !== seq) {
          return;
        }

        const stashed = stashDraft(draft);

        pendingCapture = null;
        captureWindow.hide({ returnFocus: false });
        void (async () => {
          // A cancel goes straight back to the draft; added files leave it for the next open.
          if (!(await pickFiles()) && stashed && !captureWindow.isVisible()) {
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
      getView: () => captureWindow.view(),
      menuOpen: (open) => {
        menus.set(captureWindow.webContents, open);
      },
      newDrawing: ({ draft, seq }) => {
        if (pendingCapture?.seq === seq) {
          stashDraft(draft);
          pendingCapture = null;
          captureWindow.hide({ returnFocus: false });
          newDrawing();
        }
      },
      newWindowLink: ({ draft, seq }) => {
        if (pendingCapture?.seq === seq) {
          stashDraft(draft);
          pendingCapture = null;
          captureWindow.hide({ returnFocus: false });
          openPicker(null);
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
          (draft.keepSelection && pendingCapture.selection !== null)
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
      submit: submitCapture,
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
        toast.hover(on);
      },
      open: (seq) => {
        const taken = toast.take(seq);

        if (taken === null) {
          return;
        }

        void (async () => {
          await showShelf();

          if (taken.item !== null) {
            controller.focus(taken.item);
          }
        })();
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

  notify = (message, tone = "done") => {
    if (shelf.isVisible()) {
      shelfServer.emit("notice", { message, tone });
    } else {
      toast.show(message, tone);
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
            floatOnTop: status.floatOnTop,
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
                shot = null;
                screenshotCard.hide({ returnFocus: true });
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
              if (captureWindow.isFocused()) {
                sendCaptureCommand?.({ kind: "newWindowLink" });
              } else {
                openPicker(null);
              }
            },
            takeScreenshot: () => {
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
                shot = null;
                screenshotCard.hide({ returnFocus: false });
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
            selectSection: (id) => {
              controller.apply({ id, type: "selectSection" });
            },
            setFloatOnTop,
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
            showMeAround: () => {
              void (async () => {
                await showShelf();
                tutorial.showMeAround();
              })();
            },
            whatsNew: () => {
              tutorial.showWhatsNew();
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
      captureWindow.update({
        ...captureView,
        ...captureSections(),
        shortcuts: addMenuShortcuts(),
      });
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
    shelfServer.emit("view", controller.view());
    refreshFloatingViews();
    archiveServer.emit("view", archiveView());
    refreshTray();
    refreshAppMenu();
  });
  // A click on the Dock icon brings the shelf back.
  app.on("activate", () => {
    if (!shelf.isVisible()) {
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
  shelf.onShown((bounds) => {
    toast.hide();
    e2eLog("shelfShown", { bounds });
    refreshTray();
  });
  shelf.onHidden(() => {
    // An opening that closed before a refresh finished no longer counts: the offer waits for the next.
    openedDuringRefresh = false;
    e2eLog("shelfHidden");
    refreshTray();
  });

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

      case "showMeAround": {
        void (async () => {
          await showShelf({ dock: isMac });
          tutorial.showMeAround();
        })();

        break;
      }

      case "whatsNew": {
        tutorial.showWhatsNew();
        void showShelf({ dock: isMac });
        break;
      }

      case "changelog": {
        changelogWindow.open();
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
          update: updater.state(),
          version: app.getVersion(),
        }),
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

  const settingsView = (): SettingsView => ({
    channelCanChange: channelCanChange(updater.state(), {
      quitting: quitHold.pending() || quitHold.exiting(),
      refreshing: updater.refreshing(),
    }),
    openAtLogin: app.getLoginItemSettings().openAtLogin,
    permissions: {
      accessibility: permissions.granted("accessibility"),
      screen: permissions.granted("screen"),
    },
    settings: settings.current(),
    tips: tutorial.tips(),
    version: app.getVersion(),
  });

  const settingsServer = serveContract(
    settingsContract,
    {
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
      setOpenAtLogin: (on) => {
        app.setLoginItemSettings({ openAtLogin: on });
        settingsServer.emit("view", settingsView());
      },
      setTips: (on) => {
        tutorial.setTips(on);
        settingsServer.emit("view", settingsView());
      },
      update: (change) => {
        const before = settings.current().iconIn;

        const channelChanges =
          effectiveUpdateChannel(
            { ...settings.current(), ...change },
            app.getVersion()
          ) !== updateChannel();

        if (channelChanges) {
          // A check, download or restart under way belongs to the channel it started on.
          if (!settingsView().channelCanChange) {
            settingsServer.emit("view", settingsView());

            return;
          }

          // Before the save, so nothing the old channel found can be taken meanwhile.
          updater.reset();
          heldOffer.clear();
        }

        void (async () => {
          try {
            await settings.update(change);
          } catch (error) {
            console.warn(`Settings not saved: ${errorMessage(error)}`);
          }

          if (settings.current().screenshotCards) {
            startScreenshots();
          } else {
            screenshots.stop();
            screenshotCard.hide();
          }

          if (settings.current().iconIn !== before) {
            placeIcon(settings.current().iconIn);
            // Turning into an accessory can send the app's windows away.
            settingsWindow.open();
          }

          // The user just chose this channel, so look for its newest version now.
          if (channelChanges && updater.state().kind === "idle") {
            automaticCheck.begin("now", { quiet: false });
            updater.check();
          }

          settingsServer.emit("view", settingsView());
        })();
      },
    },
    {
      appOrigin: appOrigin(),
      ipc: ipcMain,
      onRejected: logRejected,
      target: () => settingsWindow.webContents,
    }
  );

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
