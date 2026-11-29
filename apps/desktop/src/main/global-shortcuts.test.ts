import type { TapModifier } from "@shared/double-tap";
import { resolveShortcuts } from "@shared/keybindings";
import { describe, expect, it, vi } from "vite-plus/test";

import { createGlobalShortcuts } from "./global-shortcuts";

const setup = (taken: readonly string[] = []) => {
  const held = new Map<string, () => void>();
  let taps: ReadonlyMap<TapModifier, () => void> | null = null;
  const toggle = vi.fn<() => void>();
  const capture = vi.fn<() => void>();

  const shortcuts = createGlobalShortcuts(
    {
      register: (accelerator, run) => {
        if (taken.includes(accelerator) || held.has(accelerator)) {
          return false;
        }

        held.set(accelerator, run);

        return true;
      },
      setTaps: (next) => {
        taps = next;
      },
      unregister: (accelerator) => {
        held.delete(accelerator);
      },
    },
    { captureSelection: capture, toggleShelf: toggle }
  );

  return { capture, held, shortcuts, taps: () => taps, toggle };
};

describe(createGlobalShortcuts, () => {
  it("registers the default combination and double tap", () => {
    const { capture, held, shortcuts, taps, toggle } = setup();

    shortcuts.apply(resolveShortcuts({}, true));

    expect([...held.keys()]).toStrictEqual(["Control+Alt+S"]);
    held.get("Control+Alt+S")?.();
    taps()?.get("Shift")?.();

    expect(toggle).toHaveBeenCalledOnce();
    expect(capture).toHaveBeenCalledOnce();
    expect(shortcuts.unavailable()).toStrictEqual([]);
  });

  it("swaps to the user's keys, a combination for capture and a double tap for the shelf", () => {
    const { capture, held, shortcuts, taps, toggle } = setup();

    shortcuts.apply(resolveShortcuts({}, true));
    shortcuts.apply(
      resolveShortcuts(
        { captureSelection: "Alt+Command+J", toggleShelf: "DoubleControl" },
        true
      )
    );

    expect([...held.keys()]).toStrictEqual(["Alt+Command+J"]);
    expect([...(taps()?.keys() ?? [])]).toStrictEqual(["Control"]);
    held.get("Alt+Command+J")?.();
    taps()?.get("Control")?.();
    expect(capture).toHaveBeenCalledOnce();
    expect(toggle).toHaveBeenCalledOnce();
  });

  it("registers nothing for a removed shortcut", () => {
    const { held, shortcuts, taps } = setup();

    shortcuts.apply(
      resolveShortcuts({ captureSelection: null, toggleShelf: null }, true)
    );

    expect(held.size).toBe(0);
    expect(taps()?.size).toBe(0);
  });

  it("lets go of every key while paused, and takes them back after", () => {
    const { held, shortcuts, taps } = setup();

    shortcuts.apply(resolveShortcuts({}, true));
    shortcuts.pause(true);
    expect(held.size).toBe(0);
    expect(taps()).toBeNull();

    shortcuts.pause(false);
    expect([...held.keys()]).toStrictEqual(["Control+Alt+S"]);
    expect(taps()?.has("Shift")).toBeTruthy();
  });

  it("reports keys another app holds", () => {
    const { shortcuts } = setup(["Control+Alt+S", "Alt+Command+K"]);

    shortcuts.apply(resolveShortcuts({}, true));

    expect(shortcuts.unavailable()).toStrictEqual(["toggleShelf"]);
    expect(shortcuts.available("Alt+Command+K")).toBeFalsy();
    expect(shortcuts.available("Alt+Command+L")).toBeTruthy();
    expect(shortcuts.available("DoubleAlt")).toBeTruthy();
  });

  it("keeps reporting a failed key while paused, and re-checks it after", () => {
    const { shortcuts } = setup(["Control+Alt+S"]);

    shortcuts.apply(resolveShortcuts({}, true));
    shortcuts.pause(true);
    shortcuts.apply(resolveShortcuts({ newNote: "CommandOrControl+Y" }, true));

    expect(shortcuts.unavailable()).toStrictEqual(["toggleShelf"]);

    shortcuts.pause(false);

    expect(shortcuts.unavailable()).toStrictEqual(["toggleShelf"]);
  });
});
