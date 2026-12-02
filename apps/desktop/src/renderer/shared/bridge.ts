import type {
  AttachResult,
  CaptureContract,
  ArchiveContract,
  ChangelogContract,
  DrawingContract,
  OnboardingContract,
  PickerContract,
  ScreenshotContract,
  SettingsContract,
  ShelfContract,
  ToastContract,
} from "@shared/contracts";
import type { Client } from "@shared/ipc";
import type { ItemId } from "@shared/shelf";

/** The shelf's methods as the page sees them: addFiles and addFilesTo are only reachable through insetFiles (src/preload/shelf.ts). */
type ShelfClient = Omit<Client<ShelfContract>, "addFiles" | "addFilesTo">;

/** Quick capture's methods as the page sees them: addFiles is only reachable through insetFiles (src/preload/capture.ts). */
type CaptureClient = Omit<Client<CaptureContract>, "addFiles">;

/**
 * Dropped or pasted files main was never asked about, by name: each has a
 * path, and it isn't on this computer (a network share). The page says so
 * and never reads their bytes. Absent when there are none.
 */
interface Refused {
  readonly refused?: readonly string[];
}

/** How many files went to main by path, and whether it took them. */
type Added = { readonly count: number; readonly ok: boolean } & Refused;

declare global {
  // Each window's preload exposes exactly one of these (see src/preload/expose.ts).
  interface Window {
    readonly insetArchive?: Client<ArchiveContract>;
    readonly insetChangelog?: Client<ChangelogContract>;
    readonly insetShelf?: ShelfClient;
    readonly insetCapture?: CaptureClient;
    readonly insetToast?: Client<ToastContract>;
    readonly insetScreenshot?: Client<ScreenshotContract>;
    readonly insetDrawing?: Client<DrawingContract>;
    readonly insetSettings?: Client<SettingsContract>;
    readonly insetPicker?: Client<PickerContract>;
    readonly insetOnboarding?: Client<OnboardingContract>;
    readonly insetDev?: boolean;
    readonly insetFiles?: {
      readonly add: (files: readonly File[]) => Promise<Added | null>;
      /** Only in the shelf window. */
      readonly addTo?: (
        id: ItemId,
        files: readonly File[]
      ) => Promise<(AttachResult & Refused) | null>;
    };
  }
}

const require = <T>(api: T | undefined, where: string): T => {
  if (api === undefined) {
    throw new Error(`This bridge is only available in the ${where}.`);
  }

  return api;
};

export const shelfBridge = (): ShelfClient =>
  require(window.insetShelf, "shelf window");

export const captureBridge = (): CaptureClient =>
  require(window.insetCapture, "quick capture window");

export const archiveBridge = (): Client<ArchiveContract> =>
  require(window.insetArchive, "archive window");

export const changelogBridge = (): Client<ChangelogContract> =>
  require(window.insetChangelog, "changelog window");

export const screenshotBridge = (): Client<ScreenshotContract> =>
  require(window.insetScreenshot, "screenshot card");

export const toastBridge = (): Client<ToastContract> =>
  require(window.insetToast, "toast");

export const drawingBridge = (): Client<DrawingContract> =>
  require(window.insetDrawing, "drawing window");

/**
 * Adds dropped or pasted files; null when none has a path on disk, such as an
 * image copied from a page. The page never sees or sends the paths.
 */
export const addFiles = async (files: readonly File[]): Promise<Added | null> =>
  (await window.insetFiles?.add(files)) ?? null;

/** Attaches dropped or pasted files to one item; null when none has a path on disk. The page never sees or sends the paths. */
export const addFilesTo = async (
  id: ItemId,
  files: readonly File[]
): Promise<(AttachResult & Refused) | null> =>
  (await window.insetFiles?.addTo?.(id, files)) ?? null;

export const settingsBridge = (): Client<SettingsContract> =>
  require(window.insetSettings, "settings window");

export const pickerBridge = (): Client<PickerContract> =>
  require(window.insetPicker, "window-link picker");

export const onboardingBridge = (): Client<OnboardingContract> =>
  require(window.insetOnboarding, "onboarding window");
