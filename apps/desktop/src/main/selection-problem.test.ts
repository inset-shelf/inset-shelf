import { describe, expect, it } from "vite-plus/test";

import { INITIAL_PILL, stepPill } from "../shared/pill";
import type { PillEvent, PillState } from "../shared/pill";
import { addedNotice } from "./added-file";
import type { SelectionResult } from "./selection";
import {
  bannerAfter,
  captureLine,
  selectionBanner,
  selectionProblem,
  selectionUnread,
  warningToUser,
} from "./selection-problem";

/** A files capture whose clipboard was never put back, as at the deadline of a hold. */
const NOT_PUT_BACK: SelectionResult = {
  kind: "files",
  paths: ["/Users/me/a.pdf"],
  restored: false,
  unchecked: false,
};

const PUT_BACK: SelectionResult = { ...NOT_PUT_BACK, restored: true };

describe(selectionProblem, () => {
  it.each([
    [
      { kind: "concealed", which: "selection" },
      "That selection is marked private, such as a password, so it wasn’t captured.",
    ],
    [
      { kind: "unverified", which: "original" },
      "Inset couldn't check the clipboard for passwords, so it left it alone and copied nothing. Try again in a moment.",
    ],
    [
      { kind: "moved" },
      "You switched to another window before Inset could copy the selection, so it copied nothing. Try again.",
    ],
  ] as const)("says why a capture copied nothing for %o", (kind, said) => {
    expect(
      selectionProblem({ ...kind, restored: true, unchecked: false })
    ).toBe(said);
  });

  it("says a private selection may still be on a clipboard that couldn't be put back", () => {
    expect(
      selectionProblem({
        kind: "concealed",
        restored: false,
        unchecked: false,
        which: "selection",
      })
    ).toMatch(/may still hold the private selection\.$/u);
  });
});

describe("the clipboard warning of a capture", () => {
  it("goes to the user as a notice when the shelf is hidden, since its banner is out of sight", () => {
    expect(warningToUser(NOT_PUT_BACK, false)).toStrictEqual({
      message: selectionProblem(NOT_PUT_BACK),
      tone: "failed",
    });
  });

  it("goes to the user when nothing was selected and Quick Capture opens empty, as the clipboard may still not be put back", () => {
    const nothing: SelectionResult = {
      kind: "none",
      restored: false,
      unchecked: false,
    };

    expect(warningToUser(nothing, false)).toStrictEqual({
      message:
        "The clipboard could not be put back after copying your selection.",
      tone: "failed",
    });
  });

  it("stays in the shelf's banner when the shelf is showing", () => {
    expect(warningToUser(NOT_PUT_BACK, true)).toBeNull();
  });

  it("is none for a clipboard put back", () => {
    expect(warningToUser(PUT_BACK, false)).toBeNull();
  });

  it("is none for a capture that stood back for words copied in Inset: the clipboard holds them, as the user left it", () => {
    const superseded: SelectionResult = {
      kind: "superseded",
      restored: false,
      unchecked: false,
    };

    expect([
      selectionProblem(superseded),
      warningToUser(superseded, false),
    ]).toStrictEqual([null, null]);
  });

  it("keeps a failed save's reason, saying the clipboard after it in the same notice", () => {
    const failed = {
      headline: "Inset couldn't save the shelf.",
      reasons: [],
      tone: "failed",
    } as const;

    expect(warningToUser(NOT_PUT_BACK, false, failed)).toStrictEqual({
      message: `${failed.headline} ${selectionProblem(NOT_PUT_BACK)}`,
      tone: "failed",
    });
  });

  it("says the clipboard right after what failed and before each file's reason, so a failed toast's two lines show both", () => {
    const reasons = [
      "a.pdf is larger than 100 MB.",
      "b.pdf is larger than 100 MB.",
      "c.pdf is larger than 100 MB.",
    ];

    expect(
      warningToUser(NOT_PUT_BACK, false, addedNotice(0, 3, reasons, "file"))
        ?.message
    ).toBe(
      `Nothing was added. ${selectionProblem(NOT_PUT_BACK)} ${reasons.join(" ")}`
    );
  });

  it("replaces a success notice, which the shelf's items already show", () => {
    expect(
      warningToUser(NOT_PUT_BACK, false, {
        headline: "Added 1 file",
        reasons: [],
        tone: "done",
      })?.message
    ).toBe(selectionProblem(NOT_PUT_BACK));
  });

  it("says a check that ran out of time as well", () => {
    const unchecked: SelectionResult = { ...PUT_BACK, unchecked: true };

    expect(warningToUser(unchecked, false)?.message).toBe(
      selectionProblem(unchecked)
    );
  });
});

/** Plays events into the toast's own reducer and gives the notice it shows last. */
const shownAfter = (events: readonly PillEvent[]): string | null => {
  let state: PillState = INITIAL_PILL;

  for (const event of events) {
    ({ state } = stepPill(state, event));
  }

  return state.shown.kind === "notice" ? state.shown.title : null;
};

describe("the toast after a hidden-shelf capture", () => {
  const warning = warningToUser(NOT_PUT_BACK, false);

  it("shows the warning, sent after the success notice, not the success notice over it", () => {
    expect(warning).not.toBeNull();

    const shown = shownAfter([
      { title: "Added 1 file", tone: "done", type: "notified" },
      {
        title: warning?.message ?? "",
        tone: warning?.tone ?? "done",
        type: "notified",
      },
    ]);

    expect(shown).toBe(selectionProblem(NOT_PUT_BACK));
  });
});

describe("a Double Shift whose selection couldn't be read", () => {
  it.each([
    [
      { kind: "busy", restored: true, unchecked: false },
      "Another app was using the clipboard, so your selection wasn't copied. Try again.",
    ],
    [
      { kind: "busy", restored: false, unchecked: false },
      "Another app kept the clipboard busy, so your selection wasn't copied and the clipboard couldn't be put back.",
    ],
    [
      { kind: "unreadable", restored: true, unchecked: false },
      "Inset can't read the clipboard. Copy something else, then try again.",
    ],
  ] as const)(
    "opens Quick Capture empty and tells the user why, never ending in silence: %o",
    (result, told) => {
      expect({
        opensEmpty: selectionUnread(result),
        told: warningToUser(result, false),
      }).toStrictEqual({
        opensEmpty: true,
        told: { message: told, tone: "failed" },
      });
    }
  );

  it("is no other capture: one that read the selection, found none, was refused, or stood back", () => {
    const ended = { restored: true, unchecked: false };

    const others: readonly SelectionResult[] = [
      { ...ended, html: null, kind: "text", source: null, text: "x" },
      PUT_BACK,
      { ...ended, kind: "none" },
      { ...ended, kind: "superseded" },
      { ...ended, kind: "moved" },
      { ...ended, kind: "concealed", which: "original" },
      { ...ended, kind: "unverified", which: "selection" },
    ];

    expect(others.filter(selectionUnread)).toStrictEqual([]);
  });
});

describe("Quick Capture's line for a selection it couldn't read", () => {
  it.each([
    { kind: "busy", restored: true, unchecked: false },
    { kind: "unreadable", restored: true, unchecked: false },
  ] as const)(
    "says why inside Quick Capture as it opens, since a notice beside the pointer would sit under it: %o",
    (result) => {
      expect(captureLine(result, false)).toStrictEqual({
        line: selectionProblem(result),
        shown: "onOpen",
      });
    }
  );

  it("says why in the open Quick Capture's own line, under the draft it keeps: the notice sat under the window, cut off", () => {
    expect(
      captureLine({ kind: "busy", restored: true, unchecked: false }, true)
    ).toStrictEqual({
      line: "Another app was using the clipboard, so your selection wasn't copied. Try again.",
      shown: "inPlace",
    });
  });

  it("is none for a selection that was read", () => {
    expect([
      captureLine(NOT_PUT_BACK, false),
      captureLine(NOT_PUT_BACK, true),
    ]).toStrictEqual([null, null]);
  });
});

describe("the shelf's banner after a Double Shift", () => {
  it("says the problem while the shelf is open", () => {
    expect(selectionBanner(NOT_PUT_BACK, true)).toBe(
      selectionProblem(NOT_PUT_BACK)
    );
  });

  it.each([
    NOT_PUT_BACK,
    { kind: "busy", restored: true, unchecked: false },
  ] as const)(
    "is cleared while the shelf is hidden, where a notice or Quick Capture says it, so none is waiting when the shelf opens: %o",
    (result) => {
      expect(selectionBanner(result, false)).toBeNull();
    }
  );

  it("is cleared by a capture that went well", () => {
    expect(selectionBanner(PUT_BACK, true)).toBeNull();
  });
});

describe("the banner a Double Shift leaves", () => {
  const RECOVERED =
    "Your old shelf couldn't be read. A copy was kept in Inset Shelf's folder.";

  const OURS =
    "Inset can't read the clipboard. Copy something else, then try again.";

  it("is its own problem when it has one", () => {
    expect(bannerAfter(OURS, RECOVERED, null)).toBe(OURS);
  });

  it("keeps a banner Double Shift didn't set, as the one about a recovered shelf", () => {
    expect(bannerAfter(null, RECOVERED, null)).toBe(RECOVERED);
    expect(bannerAfter(null, RECOVERED, OURS)).toBe(RECOVERED);
  });

  it("clears the banner an earlier Double Shift set", () => {
    expect(bannerAfter(null, OURS, OURS)).toBeNull();
  });
});
