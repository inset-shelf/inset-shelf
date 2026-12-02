import { firstPicture } from "@shared/entry";
import {
  entry,
  fileEntry,
  pictureAttachment,
  pictureEntry,
  textEntry,
} from "@shared/fixtures/entries";
import { describe, expect, it } from "vite-plus/test";

import {
  checkedSteps,
  linksOf,
  ROW_CAPS,
  rowParts,
  rowSource,
  rowSteps,
  WINDOW_STRIP,
  windowsThatFit,
} from "./row-parts";

const uuid = (n: number): string =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const windowRef = (n: number) => ({
  app: "Safari",
  appPath: null,
  capturedAt: "2026-11-05T10:00:00.000Z",
  description: "",
  document: null,
  id: uuid(100 + n),
  thumb: null,
  title: `Window ${n}`,
  url: null,
});

const step = (n: number, text: string, done = false) => ({
  done,
  id: uuid(200 + n),
  text,
});

const FULL = {
  description: "Why it matters",
  due: "2026-11-01",
  steps: [step(1, "Ask", true), step(2, "Book"), step(3, "  ")],
  windows: [windowRef(1), windowRef(2)],
};

/** An attached picture with these pins. */
const sketch = (
  n: number,
  pins: readonly { label?: string; x: number; y: number }[]
) => ({
  addedAt: "2026-11-20T10:00:00.000Z",
  id: uuid(460 + n),
  image: {
    file: `${uuid(470 + n)}.png`,
    heightPx: 10,
    pixelsPerDip: 1,
    widthPx: 10,
  },
  kind: "image" as const,
  name: `Sketch ${n}`,
  pins: [...pins],
});

/** A note with this many attached files. */
const attached = (count: number) =>
  textEntry({
    attachments: Array.from({ length: count }, (_, n) => ({
      addedAt: "2026-11-20T10:00:00.000Z",
      file: {
        bytes: 3,
        name: `File ${n}.pdf`,
        stored: `${uuid(300 + n)}.pdf`,
      },
      id: uuid(400 + n),
      kind: "file",
    })),
  });

describe(rowParts, () => {
  it("shows a plain note's words alone: no badges, nothing to open", () => {
    expect(rowParts(textEntry(), false)).toStrictEqual({
      badges: [],
      badgesOn: "source",
      open: null,
      picture: null,
      preview: null,
      strip: null,
      tiles: [],
    });
  });

  it("shows the open row's first three attachments as tiles and counts the rest for details", () => {
    expect(
      [attached(0), attached(2), attached(12)].map(
        (item) => rowParts(item, true).strip
      )
    ).toStrictEqual([null, { more: 0, shown: 2 }, { more: 9, shown: 3 }]);
  });

  it("closed, shows one picture at the row's end, and counts the attachments it leaves for the open row", () => {
    const picture = {
      addedAt: "2026-11-20T10:00:00.000Z",
      id: uuid(450),
      image: {
        file: `${uuid(451)}.png`,
        heightPx: 10,
        pixelsPerDip: 1,
        widthPx: 10,
      },
      kind: "image" as const,
      name: "Sketch",
      pins: [],
    };

    const files = attached(3).attachments;
    const linked = textEntry({ windows: [windowRef(1), windowRef(2)] });
    const shot = pictureEntry({ attachments: files });
    const mixed = textEntry({ attachments: [...files, picture] });

    expect([
      rowParts(pictureEntry(), false).preview,
      rowParts(shot, false).preview,
      rowParts(mixed, false).preview,
      rowParts(attached(2), false).preview,
      rowParts(linked, false).preview,
      rowParts(
        textEntry({
          context: { app: "Safari", appLink: null, title: "plan", url: null },
          windows: [windowRef(1)],
        }),
        false
      ).preview,
      rowParts(fileEntry({ windows: [windowRef(1)] }), false).preview,
      rowParts(pictureEntry(), true).preview,
      rowParts(attached(2), false).strip,
    ]).toStrictEqual([
      {
        attachment: pictureEntry().attachments[0],
        kind: "attachment",
        more: 0,
      },
      { attachment: shot.attachments[0], kind: "attachment", more: 3 },
      { attachment: mixed.attachments[3], kind: "attachment", more: 3 },
      { attachment: attached(2).attachments[0], kind: "attachment", more: 1 },
      { kind: "window", more: 0, window: linked.windows[0] },
      null,
      {
        attachment: fileEntry().attachments[0],
        kind: "attachment",
        more: 0,
      },
      null,
      null,
    ]);
  });

  it("open, shows the first picture large and the other attachments as tiles", () => {
    const files = attached(12).attachments;
    const shot = pictureEntry({ attachments: files });
    const [own] = shot.attachments;

    const noted = textEntry({
      attachments: [
        ...files.slice(0, 1),
        sketch(1, [{ label: "Crack", x: 2, y: 2 }]),
      ],
    });

    expect(
      [shot, noted, attached(2)].map((item) => {
        const { picture, strip, tiles } = rowParts(item, true);

        return { picture: picture?.id ?? null, strip, tiles: tiles.length };
      })
    ).toStrictEqual([
      { picture: own?.id, strip: { more: 9, shown: 3 }, tiles: 12 },
      { picture: uuid(461), strip: { more: 0, shown: 1 }, tiles: 1 },
      { picture: null, strip: { more: 0, shown: 2 }, tiles: 2 },
    ]);
    expect(rowParts(noted, true).tiles).toStrictEqual(files.slice(0, 1));
    expect(rowParts(noted, true).open?.pins).toStrictEqual({
      more: 0,
      shown: 1,
    });
  });

  it("counts the pins of a note's attached picture, as of an image's own", () => {
    const pinned = textEntry({
      attachments: [
        sketch(1, [
          { x: 1, y: 1 },
          { x: 2, y: 2 },
        ]),
      ],
    });

    expect(rowParts(pinned, false).badges).toStrictEqual([
      { count: 2, kind: "pins" },
    ]);
  });

  it("puts what is set on the quiet line, most telling first, three at most", () => {
    const pinned = pictureEntry({
      ...FULL,
      pins: [{ x: 1, y: 1 }],
    });

    expect(rowParts(pinned, false).badges).toStrictEqual([
      { due: "2026-11-01", kind: "due" },
      { done: 1, kind: "steps", total: 2 },
      { count: 2, kind: "windows" },
    ]);
  });

  it("drops the step and window counts once the row is open, as it lists them", () => {
    const parts = rowParts(textEntry(FULL), true);

    expect(parts.badges).toStrictEqual([{ due: "2026-11-01", kind: "due" }]);
    expect(parts.open).toMatchObject({
      description: true,
      links: false,
      pins: null,
      steps: { more: 0, moreDone: 0 },
      windows: 2,
    });
  });

  it("lists only what is set: blank steps and unlabelled pins count for nothing", () => {
    const parts = rowParts(
      pictureEntry({ pins: [{ x: 1, y: 1 }], steps: [step(4, " ")] }),
      true
    );

    expect(parts.open).toStrictEqual({
      description: false,
      links: false,
      pins: null,
      steps: null,
      windows: 0,
    });
    expect(parts.badges).toStrictEqual([{ count: 1, kind: "pins" }]);
  });

  it("drops the pin count once the open row lists the pins' labels", () => {
    const labelled = pictureEntry({ pins: [{ label: "Button", x: 1, y: 1 }] });

    expect(rowParts(labelled, false).badges).toStrictEqual([
      { count: 1, kind: "pins" },
    ]);
    expect(rowParts(labelled, true).badges).toStrictEqual([]);
  });

  it("carries a closed row's badges on its second line, with or without a source", () => {
    expect(rowParts(fileEntry({ due: "2026-11-01" }), false).badgesOn).toBe(
      "source"
    );
    expect(
      rowParts(
        fileEntry({
          context: { app: "Preview", appLink: null, title: "plan", url: null },
        }),
        false
      ).badgesOn
    ).toBe("source");
  });

  it("carries the badges of an open row without a source on its foot line, and on its source line otherwise", () => {
    const sourced = textEntry({
      context: { app: "Safari", appLink: null, title: "plan", url: null },
      due: "2026-11-01",
    });

    expect(rowParts(textEntry({ due: "2026-11-01" }), true).badgesOn).toBe(
      "foot"
    );
    expect(rowParts(textEntry({ due: "2026-11-01" }), false).badgesOn).toBe(
      "source"
    );
    expect(rowParts(sourced, true).badgesOn).toBe("source");
    expect(rowParts(fileEntry({ due: "2026-11-01" }), true).badgesOn).toBe(
      "foot"
    );
    expect(
      rowParts(
        fileEntry({ due: "2026-11-01", origin: "/Users/someone/plan.pdf" }),
        true
      ).badgesOn
    ).toBe("source");
  });
});

describe(rowSource, () => {
  const context = {
    app: "Safari",
    appLink: null,
    code: null,
    title: "Key handover",
    url: "https://example.com/keys",
  };

  it("names where an entry was captured, whatever kind of entry it is", () => {
    expect(
      [
        textEntry({ context }),
        textEntry({ context, via: "selection" }),
        pictureEntry({ context, source: "Built-in Display" }),
        fileEntry({ context, origin: "/Users/someone/plan.pdf" }),
      ].map((item) => rowSource(item, "/Users/someone"))
    ).toStrictEqual(
      Array.from({ length: 4 }, () => ({ context, kind: "context" }))
    );
  });

  it.each([
    [
      "/Users/someone/Projects/Office move/plan.pdf",
      "/Users/someone",
      "~/Projects/Office move",
    ],
    [
      "C:\\Users\\someone\\Documents\\plan.pdf",
      "C:\\Users\\someone",
      "~\\Documents",
    ],
  ])(
    "names the folder %s came from, from home, for a file or a picture added from one",
    (origin, home, folder) => {
      expect([
        rowSource(fileEntry({ origin }), home),
        rowSource(fileEntry({ origin, title: "Floor plan" }), home),
        rowSource(
          entry({
            attachments: [pictureAttachment({ origin })],
            text: "",
            via: "file",
          }),
          home
        ),
      ]).toStrictEqual(
        Array.from({ length: 3 }, () => ({ folder, kind: "folder" }))
      );
    }
  );

  it("names nothing for an entry with no source: never its kind, its time, its size, its display, a linked window or a context that names nothing", () => {
    expect(
      [
        textEntry(),
        textEntry({ via: "selection" }),
        textEntry({ windows: [windowRef(1), windowRef(2)] }),
        fileEntry(),
        fileEntry({ title: "Floor plan" }),
        pictureEntry({ source: "Built-in Display", title: "Login" }),
        pictureEntry({ source: "Studio Display" }),
        pictureEntry({ note: "The button", via: "drawing" }),
        pictureEntry({ via: "paste" }),
        pictureEntry({ via: "area" }),
        pictureEntry({ via: "pin" }),
        textEntry({
          context: { app: null, appLink: null, title: null, url: null },
        }),
      ].map((item) => rowSource(item, "/Users/someone"))
    ).toStrictEqual(Array.from({ length: 12 }, () => null));
  });
});

/** An image with this many labelled pins. */
const labelled = (count: number) =>
  pictureEntry({
    pins: Array.from({ length: count }, (_, n) => ({
      label: `Pin ${n}`,
      x: n,
      y: n,
    })),
  });

describe("an open row's caps", () => {
  it("lists every labelled pin up to three, then counts the rest", () => {
    expect(rowParts(labelled(3), true).open?.pins).toStrictEqual({
      more: 0,
      shown: 3,
    });
    expect(rowParts(labelled(30), true).open?.pins).toStrictEqual({
      more: 27,
      shown: ROW_CAPS.pins,
    });
  });

  it("lists up to five steps, then counts the rest and how many of them are done", () => {
    const steps = Array.from({ length: 20 }, (_, n) =>
      step(10 + n, `Step ${n}`, n < 3)
    );

    const listed = rowParts(textEntry({ steps }), true).open?.steps;

    expect(listed?.shown.map((each) => each.text)).toStrictEqual([
      "Step 3",
      "Step 4",
      "Step 5",
      "Step 6",
      "Step 7",
    ]);
    expect([listed?.more, listed?.moreDone]).toStrictEqual([15, 3]);
  });

  it("shows every part it has whatever the others hold", () => {
    const crowded = pictureEntry({
      description: "Why it matters",
      pins: firstPicture(labelled(30))?.pins ?? [],
      steps: Array.from({ length: 20 }, (_, n) => step(10 + n, `Step ${n}`)),
      windows: Array.from({ length: 10 }, (_, n) => windowRef(n)),
    });

    expect(rowParts(crowded, true).open).toMatchObject({
      description: true,
      pins: { more: 27, shown: 3 },
      steps: { more: 15, moreDone: 0 },
      windows: 10,
    });
  });

  it("folds an open text row's links to one line each once its description passes three lines", () => {
    const { open } = rowParts(
      textEntry({
        description: "Why",
        links: [{ text: "Quote", url: "https://example.com/quote" }],
      }),
      true
    );

    expect([linksOf(open, 3), linksOf(open, 4)]).toStrictEqual([
      "listed",
      "folded",
    ]);
    expect(linksOf(rowParts(textEntry(), true).open, 9)).toBe("none");
  });

  it("puts as many windows on one line as fit, with room for +N when some don't", () => {
    // Four thumbnails are 48 px each with 6 px between: 210 px.
    expect(windowsThatFit(210, 4)).toBe(4);
    expect(windowsThatFit(210, 10)).toBe(3);
    expect(windowsThatFit(500, 10)).toBe(8);
    expect(windowsThatFit(560, 2)).toBe(2);
  });

  it("never counts more windows than the line holds at the sizes the strip draws them at, and never one fewer than fit", () => {
    const { gap, more, thumb } = WINDOW_STRIP;

    /** What the strip takes: the thumbnails with a gap between, then a gap and "+N" when some are left out. */
    const taken = (shown: number, total: number): number =>
      shown * thumb.width +
      Math.max(0, shown - 1) * gap +
      (shown < total ? (shown === 0 ? 0 : gap) + more : 0);

    const wrong = Array.from({ length: 600 }, (_, width) => width).filter(
      (width) => {
        const shown = windowsThatFit(width, 25);

        return (
          // A line too narrow for even "+N" still shows it, alone.
          (taken(shown, 25) > width && shown > 0) ||
          (shown < 25 && taken(shown + 1, 25) <= width)
        );
      }
    );

    expect(wrong).toStrictEqual([]);
  });
});

describe("the steps an open row lists", () => {
  const STEPS = [
    step(1, "Ask Marco", true),
    step(2, "Read the draft", true),
    step(3, "Book the room"),
    step(4, "   "),
    step(5, "Send the invite"),
    step(6, "Print the agenda"),
  ];

  /** The words of the first `shown` steps a row lists that opened with `atOpen` and now holds `now`. */
  const listed = (
    shown: number,
    atOpen: readonly ReturnType<typeof step>[] = STEPS,
    now: readonly ReturnType<typeof step>[] = atOpen
  ): readonly string[] =>
    rowSteps(textEntry({ steps: [...now] }).steps, checkedSteps(atOpen))
      .slice(0, shown)
      .map((each) => each.text);

  it("shows the steps still to do before checked ones, however few fit", () => {
    expect(listed(2)).toStrictEqual(["Book the room", "Send the invite"]);
  });

  it("keeps the stored order among open steps and among checked ones, and leaves out a step without words", () => {
    expect(listed(9)).toStrictEqual([
      "Book the room",
      "Send the invite",
      "Print the agenda",
      "Ask Marco",
      "Read the draft",
    ]);
  });

  it("leaves a step ticked in the open row where it is, and puts it after the open ones the next time the row opens", () => {
    const ticked = STEPS.map((each) =>
      each.text === "Book the room" ? { ...each, done: true } : each
    );

    expect(listed(2, STEPS, ticked)).toStrictEqual([
      "Book the room",
      "Send the invite",
    ]);
    expect(listed(2, ticked)).toStrictEqual([
      "Send the invite",
      "Print the agenda",
    ]);
  });

  it("cuts the list in the order it opened with, so a step ticked there doesn't move or leave it", () => {
    const many = [...STEPS, step(7, "Order lunch"), step(8, "Thank everyone")];

    const ticked = many.map((each) =>
      each.text === "Book the room" ? { ...each, done: true } : each
    );

    const cut = rowParts(textEntry({ steps: ticked }), true, checkedSteps(many))
      .open?.steps;

    expect(cut?.shown.map((each) => each.text)).toStrictEqual([
      "Book the room",
      "Send the invite",
      "Print the agenda",
      "Order lunch",
      "Thank everyone",
    ]);
    expect([cut?.more, cut?.moreDone]).toStrictEqual([2, 2]);
  });
});
