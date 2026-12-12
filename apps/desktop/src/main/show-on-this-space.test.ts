import { describe, expect, it } from "vite-plus/test";

import { showOnThisSpace } from "./show-on-this-space";

/** A window for showOnThisSpace that records what it was asked to do. */
const fakeWindow = (steps: string[]) => ({
  focus: () => {
    steps.push("focus");
  },
  setVisibleOnAllWorkspaces: (
    on: boolean,
    options?: { visibleOnFullScreen?: boolean }
  ) => {
    steps.push(
      `everySpace:${String(on)}:${String(options?.visibleOnFullScreen)}`
    );
  },
  show: () => {
    steps.push("show");
  },
  showInactive: () => {
    steps.push("showInactive");
  },
});

describe(showOnThisSpace, () => {
  it("on macOS puts the window on this Space before a hidden Inset is unhidden, so macOS doesn't switch to another Space", () => {
    const steps: string[] = [];

    showOnThisSpace(fakeWindow(steps), {
      appHidden: () => true,
      everySpace: true,
      mac: true,
      unhideApp: () => {
        steps.push("unhideApp");
      },
    });

    expect(steps).toStrictEqual([
      "everySpace:true:true",
      "showInactive",
      "unhideApp",
      "show",
      "focus",
    ]);
  });

  it("on macOS leaves an Inset that isn't hidden as it is", () => {
    const steps: string[] = [];

    showOnThisSpace(fakeWindow(steps), {
      appHidden: () => false,
      everySpace: true,
      mac: true,
      unhideApp: () => {
        steps.push("unhideApp");
      },
    });

    expect(steps).toStrictEqual([
      "everySpace:true:true",
      "showInactive",
      "show",
      "focus",
    ]);
  });

  it("on macOS keeps a one-Space window (the shelf) on this Space once it is shown, still over full-screen apps", () => {
    const steps: string[] = [];

    showOnThisSpace(fakeWindow(steps), {
      appHidden: () => true,
      everySpace: false,
      mac: true,
      unhideApp: () => {
        steps.push("unhideApp");
      },
    });

    expect(steps).toStrictEqual([
      "everySpace:true:true",
      "showInactive",
      "unhideApp",
      "show",
      "focus",
      "everySpace:false:true",
    ]);
  });

  it("on Windows only shows and focuses, as before", () => {
    const steps: string[] = [];

    showOnThisSpace(fakeWindow(steps), {
      appHidden: () => true,
      everySpace: false,
      mac: false,
      unhideApp: () => {
        steps.push("unhideApp");
      },
    });

    expect(steps).toStrictEqual(["show", "focus"]);
  });
});
