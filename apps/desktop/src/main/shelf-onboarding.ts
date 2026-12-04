import { access } from "node:fs/promises";
import path from "node:path";

import type { OnboardingContract, SetupView } from "@shared/contracts";
import type { Handlers } from "@shared/ipc";
import type { HandOff } from "@shared/onboarding";

import type { LoginItem } from "./login-item";
import type { Onboarding, PermissionEntry } from "./permissions/onboarding";

/**
 * Inset Shelf's words for the permission onboarding (src/main/permissions/):
 * what it is, what it asks for and why, and how Done hands over. Another
 * app passes its own.
 */
export const SHELF_TAGLINE =
  "Inset Shelf keeps what you capture in a list beside your work.";

export const SHELF_HANDOFF: HandOff = {
  later:
    "Inset Shelf works without the permissions you skipped. Set Up Permissions… in the Inset Shelf menu or the menu bar icon’s menu asks again.",
  ready:
    "Inset Shelf is ready. A short Getting started list on the shelf shows the rest.",
  showAround: "Show Me Around",
  start: "Start Using Inset Shelf",
};

/** What Inset Shelf asks for, why, and the features each one turns on. */
export const SHELF_PERMISSIONS: readonly PermissionEntry[] = [
  {
    features: ["Double Shift"],
    id: "accessibility",
    purpose:
      "Notices Double Shift and reads the page address of what you save.",
  },
  {
    features: ["window links"],
    id: "screen",
    purpose: "Shows window titles and lets you link windows.",
  },
];

/**
 * What Inset Shelf keeps in its data folder. Builds from before setup
 * existed made `attachments` at every launch, but wrote the JSON files
 * only on a change, so a folder with `attachments` alone ran before.
 */
const EARLIER_DATA = [
  "attachments",
  "settings.json",
  "shelf.json",
  "shelf.json.prev",
  "updater.log",
];

/**
 * Inset Shelf ran in this data folder before, so setup marks itself done
 * without showing. Read before the stores create their files.
 */
export const ranBefore = async (dataDir: string): Promise<boolean> => {
  const found = await Promise.all(
    EARLIER_DATA.map(async (name) => {
      try {
        await access(path.join(dataDir, name));

        return true;
      } catch {
        return false;
      }
    })
  );

  return found.includes(true);
};

/** The macOS major version, for list names macOS 27 changed. */
export const osMajor = (version: string): number => {
  const major = Math.trunc(Number(version.split(".")[0] ?? ""));

  return Number.isFinite(major) ? major : 0;
};

export interface ShelfSetup {
  readonly view: () => SetupView;
  readonly setOpenAtLogin: (on: boolean) => void;
}

/**
 * Inset Shelf's own choices in setup, on macOS and Windows. Each shows the
 * setting as the system has it and changes it only when the user does, so
 * skipping setup or coming back to it leaves an earlier choice alone.
 */
export const createShelfSetup = (deps: {
  /** The login item Settings › Open at Login reads and changes. */
  readonly loginItem: LoginItem;
  /** A choice changed: setup and Settings show it. */
  readonly onChange: () => void;
}): ShelfSetup => ({
  setOpenAtLogin: (on) => {
    deps.loginItem.setOpensAtLogin(on);
    deps.onChange();
  },
  view: () => ({ openAtLogin: deps.loginItem.opensAtLogin() }),
});

/** What the setup window may ask main for: the flow's own buttons, and Inset Shelf's choices. */
export const shelfOnboardingHandlers = (deps: {
  readonly onboarding: Onboarding;
  readonly setup: ShelfSetup;
  readonly fitHeight: (height: number) => void;
  readonly startDrag: () => void;
}): Handlers<OnboardingContract> => ({
  allow: deps.onboarding.allow,
  back: deps.onboarding.back,
  finish: deps.onboarding.finish,
  fitHeight: deps.fitHeight,
  getSetup: deps.setup.view,
  getView: deps.onboarding.view,
  next: deps.onboarding.next,
  reopen: () => {
    void deps.onboarding.reopen();
  },
  setOpenAtLogin: deps.setup.setOpenAtLogin,
  skip: deps.onboarding.skip,
  startDrag: deps.startDrag,
});
