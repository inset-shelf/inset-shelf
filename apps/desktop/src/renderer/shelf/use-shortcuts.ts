import { resolveShortcuts } from "@shared/keybindings";
import type { ShortcutMap, ShortcutsView } from "@shared/keybindings";
import { keyText } from "@shared/shortcut";
import { useSyncExternalStore } from "react";

import { shelfBridge } from "@/shared/bridge";
import { isMac } from "@/shared/platform";

/**
 * The keyboard shortcuts as the user set them, for every menu, tooltip and
 * hint in the shelf. Starts at the defaults until main answers, and follows
 * every change after.
 */
let view: ShortcutsView = {
  keys: resolveShortcuts({}, isMac),
  unavailable: [],
};

const listeners = new Set<() => void>();

const publish = (next: ShortcutsView): void => {
  view = next;

  for (const listener of listeners) {
    listener();
  }
};

let started = false;

const start = (): void => {
  if (started) {
    return;
  }

  started = true;

  const api = shelfBridge();

  api.on("shortcuts", publish);
  void api.getShortcuts().then(publish);
};

const subscribe = (listener: () => void): (() => void) => {
  start();
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

const snapshot = (): ShortcutsView => view;

export const useShortcutsView = (): ShortcutsView =>
  useSyncExternalStore(subscribe, snapshot);

export const useShortcuts = (): ShortcutMap => useShortcutsView().keys;

/** A shortcut's keys as this system writes them, or null once removed. */
export const keysText = (binding: string | null): string | null =>
  binding === null ? null : keyText(binding, isMac);
