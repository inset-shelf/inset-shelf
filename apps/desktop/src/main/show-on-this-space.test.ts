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

  it("on macOS keeps a one-Space window (the shelf) on this Space only later, once it is here, still over full-screen apps", () => {
    const steps: string[] = [];
    const pending: (() => void)[] = [];

    showOnThisSpace(fakeWindow(steps), {
      appHidden: () => true,
      everySpace: false,
      later: (leaveOtherSpaces) => {
        steps.push("later");
        pending.push(leaveOtherSpaces);
      },
      mac: true,
      unhideApp: () => {
        steps.push("unhideApp");
      },
    });

    const shown = [...steps];

    for (const run of pending) {
      run();
    }

    expect({ settled: steps.slice(shown.length), shown }).toStrictEqual({
      settled: ["everySpace:false:true"],
      shown: [
        "everySpace:true:true",
        "showInactive",
        "unhideApp",
        "show",
        "focus",
        "later",
      ],
    });
  });

  it("on Windows only shows and focuses, as before", () => {
    const steps: string[] = [];

    showOnThisSpace(fakeWindow(steps), {
      appHidden: () => true,
      everySpace: false,
      later: () => {
        steps.push("later");
      },
      mac: false,
      unhideApp: () => {
        steps.push("unhideApp");
      },
    });

    expect(steps).toStrictEqual(["show", "focus"]);
  });
});
