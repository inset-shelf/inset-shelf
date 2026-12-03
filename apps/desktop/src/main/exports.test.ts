import {
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it, vi } from "vite-plus/test";

import {
  createClipboardStaging,
  createDragStaging,
  createOpenedStaging,
  createShotStaging,
} from "./exports";

// Staging never draws a picture.
vi.mock(import("electron"), () => ({}));

describe(createDragStaging, () => {
  it("knows its own files however a drop spells the temporary folder, so a drag back onto the shelf adds nothing", () => {
    const real = realpathSync.native(
      mkdtempSync(path.join(tmpdir(), "inset-staging-"))
    );

    // macOS keeps temporary files under /var, a link to /private/var: the app is handed one spelling, a drop can name the other.
    const link = `${real}-link`;

    // A junction on Windows, which needs no rights to make; other systems ignore the type.
    symlinkSync(real, link, "junction");

    const staging = createDragStaging(link);

    const file = staging.write(
      "screenshot-drag-1",
      "Screenshot.png",
      new Uint8Array([137, 80, 78, 71])
    );

    expect({
      other: staging.contains(path.join(real, "Screenshot.png")),
      real: staging.contains(realpathSync.native(file)),
      written: staging.contains(file),
    }).toStrictEqual({ other: false, real: true, written: true });
  });

  it("knows its own file dropped through a link to its folder from elsewhere, and a file of its own already removed", () => {
    const staging = createDragStaging(
      mkdtempSync(path.join(tmpdir(), "inset-staging-"))
    );

    const file = staging.write(
      "item-1",
      "Offer.png",
      new Uint8Array([137, 80, 78, 71])
    );

    // A link on the Desktop to the shelf's staging folder: a drop names the file through it.
    const root = path.dirname(path.dirname(file));

    const link = path.join(
      mkdtempSync(path.join(tmpdir(), "inset-desktop-")),
      "stage-link"
    );

    symlinkSync(root, link, "junction");

    const linked = staging.contains(path.join(link, "item-1", "Offer.png"));

    rmSync(file);
    expect({ linked, removed: staging.contains(file) }).toStrictEqual({
      linked: true,
      removed: true,
    });
  });
});

const PNG = new Uint8Array([137, 80, 78, 71]);

describe("the room a staged copy's name has", () => {
  it("is what the Windows path of its own folder leaves of 259 characters, for a dragged copy and for a copied one", () => {
    const temp = mkdtempSync(path.join(tmpdir(), "inset-room-"));

    try {
      const drags = createDragStaging(temp, "win32");
      const clipboard = createClipboardStaging(temp, "win32");
      const dragged = path.join("item", "attachment");
      const copied = clipboard.open();

      expect([
        path.join(temp, "Inset Shelf", dragged, "n".repeat(200)).length -
          200 +
          drags.room(dragged).units,
        path.join(copied, "n".repeat(200)).length -
          200 +
          clipboard.room(copied).units,
      ]).toStrictEqual([259, 259]);
    } finally {
      rmSync(temp, { force: true, recursive: true });
    }
  });

  it("is a folder's 255 bytes alone on macOS", () => {
    const temp = mkdtempSync(path.join(tmpdir(), "inset-room-"));

    try {
      const copied = createClipboardStaging(temp, "darwin");

      expect([
        createDragStaging(temp, "darwin").room("item"),
        copied.room(copied.open()),
      ]).toStrictEqual([
        { bytes: 255, units: Number.POSITIVE_INFINITY },
        { bytes: 255, units: Number.POSITIVE_INFINITY },
      ]);
    } finally {
      rmSync(temp, { force: true, recursive: true });
    }
  });
});

describe(createShotStaging, () => {
  it("removes a drag's copy with its folder, and keeps a file another app saved beside the copy, folder and all", () => {
    const staging = createShotStaging(
      mkdtempSync(path.join(tmpdir(), "inset-staging-"))
    );

    const alone = staging.write("drag-1", "Screenshot.png", PNG);
    const copy = staging.write("drag-2", "Screenshot.png", PNG);
    // Preview's Save As puts the user's file beside the copy it opened.
    const theirs = path.join(path.dirname(copy), "Screenshot marked.png");

    writeFileSync(theirs, PNG);
    staging.remove(alone);
    staging.remove(copy);
    expect({
      alone: existsSync(path.dirname(alone)),
      copy: existsSync(copy),
      theirs: existsSync(theirs),
    }).toStrictEqual({ alone: false, copy: false, theirs: true });
  });

  it("keeps its copies out of the shelf's own staging, which is swept whole at startup and at quit", () => {
    const temp = mkdtempSync(path.join(tmpdir(), "inset-staging-"));
    const copy = createShotStaging(temp).write("drag-1", "Screenshot.png", PNG);
    const shelf = createDragStaging(temp);

    shelf.write("item-1", "Offer.png", PNG);
    shelf.clear();
    expect({
      copy: existsSync(copy),
      filtered: shelf.contains(copy),
    }).toStrictEqual({
      copy: true,
      filtered: false,
    });
  });
});

/** A temporary folder with a file the shelf holds, to open copies of. */
const shelfFile = () => {
  const temp = mkdtempSync(path.join(tmpdir(), "inset-staging-"));
  const stored = path.join(temp, "stored.pdf");

  writeFileSync(stored, "offer");

  return { stored, temp };
};

describe(createOpenedStaging, () => {
  it("removes an entry's opened copy with its folder when the entry goes, and keeps another entry's", () => {
    const { stored, temp } = shelfFile();
    const opened = createOpenedStaging(temp);
    const gone = opened.copy("item-1", "Offer.pdf", stored);
    const kept = opened.copy("item-2", "Offer.pdf", stored);

    opened.clear("item-1");
    expect({
      gone: existsSync(path.dirname(gone)),
      kept: readFileSync(kept, "utf-8"),
      names: [path.basename(gone), path.basename(kept)],
    }).toStrictEqual({
      gone: false,
      kept: "offer",
      names: ["Offer.pdf", "Offer.pdf"],
    });
  });

  it.each([
    ["the entry's removal", "removal"],
    ["quitting", "quit"],
    ["the next start, after a session that never quit", "start"],
  ] as const)(
    "keeps a document another app saved beside an opened copy through %s, and removes the copy",
    (_when, when) => {
      const { stored, temp } = shelfFile();
      const opened = createOpenedStaging(temp);
      const copy = opened.copy("item-1", "Offer.pdf", stored);
      // Preview's Save As puts the user's document beside the copy it opened.
      const theirs = path.join(path.dirname(copy), "Offer signed.pdf");

      writeFileSync(theirs, "signed");

      if (when === "removal") {
        opened.clear("item-1");
      } else if (when === "quit") {
        opened.clear();
      } else {
        createOpenedStaging(temp).clear();
      }

      // The next start and the quit after it leave the document too.
      createOpenedStaging(temp).clear();
      createOpenedStaging(temp).clear();
      expect({
        copy: existsSync(copy),
        theirs: readFileSync(theirs, "utf-8"),
      }).toStrictEqual({ copy: false, theirs: "signed" });
    }
  );

  it("opens a file twice as two copies, so the second writes over none an app holds open", () => {
    const { stored, temp } = shelfFile();
    const opened = createOpenedStaging(temp);
    const first = opened.copy("item-1", "Offer.pdf", stored);

    writeFileSync(first, "edited");

    const second = opened.copy("item-1", "Offer.pdf", stored);

    expect({
      first: readFileSync(first, "utf-8"),
      second: readFileSync(second, "utf-8"),
    }).toStrictEqual({ first: "edited", second: "offer" });
  });

  it("keeps its copies out of the shelf's drag staging, which is swept whole, and is no dragged copy", () => {
    const { stored, temp } = shelfFile();
    const opened = createOpenedStaging(temp);
    const drags = createDragStaging(temp);
    const copy = opened.copy("item-1", "Offer.pdf", stored);

    drags.write("item-1", "Offer.png", PNG);
    drags.clear("item-1");
    drags.clear();
    expect({
      copy: existsSync(copy),
      dragged: drags.contains(copy),
      opened: opened.contains(copy),
      stored: opened.contains(stored),
    }).toStrictEqual({
      copy: true,
      dragged: false,
      opened: true,
      stored: false,
    });
  });

  it.each(["EBUSY", "EPERM"])(
    "leaves a copy an app holds open (%s) at the entry's removal, at quit and at the next start, throwing nothing, and removes it once the app lets go",
    (code) => {
      const { stored, temp } = shelfFile();
      const held = new Set<string>();

      /** Windows refuses to remove a file an app has open without sharing its deletion. */
      const remove = (file: string): void => {
        if (held.has(file)) {
          throw Object.assign(new Error(`${code}: unlink '${file}'`), { code });
        }

        rmSync(file, { force: true });
      };

      const opened = createOpenedStaging(temp, remove);
      const locked = opened.copy("item-1", "Offer.docx", stored);
      const free = opened.copy("item-1", "Notes.txt", stored);
      const other = opened.copy("item-2", "Plan.pdf", stored);

      held.add(locked);

      const threw = [
        () => {
          opened.clear("item-1");
        },
        () => {
          opened.clear();
        },
        () => {
          createOpenedStaging(temp, remove).clear();
        },
      ].map((cleanup) => {
        try {
          cleanup();

          return null;
        } catch (error) {
          return String(error);
        }
      });

      const whileHeld = existsSync(locked);

      held.clear();
      createOpenedStaging(temp, remove).clear();
      expect({
        free: existsSync(free),
        locked: existsSync(path.dirname(path.dirname(locked))),
        other: existsSync(other),
        threw,
        whileHeld,
      }).toStrictEqual({
        free: false,
        locked: false,
        other: false,
        threw: [null, null, null],
        whileHeld: true,
      });
    }
  );

  it("refuses a name that leaves its folder", () => {
    const { stored, temp } = shelfFile();

    expect(() =>
      createOpenedStaging(temp).copy(
        "item-1",
        path.join("..", "..", "Offer.pdf"),
        stored
      )
    ).toThrow("leaves the staging folder");
  });
});

/** The clipboard's staging and the drags', in one temporary folder as the app has them. */
const stagings = () => {
  const temp = mkdtempSync(path.join(tmpdir(), "inset-staging-"));

  return {
    clipboard: createClipboardStaging(temp),
    drags: createDragStaging(temp),
    temp,
  };
};

describe(createClipboardStaging, () => {
  it("stages a copied file and a copied picture under their names, resolving once the bytes are in place", async () => {
    const { clipboard, temp } = stagings();
    const stored = path.join(temp, "stored.pdf");
    const folder = clipboard.open();

    writeFileSync(stored, "offer");

    const file = await clipboard.copy(folder, "Offer 2026-114.pdf", stored);
    const picture = await clipboard.write(folder, "floor plan.png", PNG);

    expect({
      file: readFileSync(file, "utf-8"),
      names: [path.basename(file), path.basename(picture)],
      picture: new Uint8Array(readFileSync(picture)),
    }).toStrictEqual({
      file: "offer",
      names: ["Offer 2026-114.pdf", "floor plan.png"],
      picture: PNG,
    });
  });

  it("keeps the files the clipboard names while the entry's dragged copies are cleared, by an annotation save, a removal or quitting, until a later copy reaches the clipboard", async () => {
    const { clipboard, drags } = stagings();
    const first = clipboard.open();
    const copied = await clipboard.write(first, "floor plan.png", PNG);

    await clipboard.settle(first, true);
    drags.write("item-1", "floor plan.png", PNG);
    drags.clear("item-1");
    drags.clear();

    const afterClears = existsSync(copied);
    const second = clipboard.open();
    const later = await clipboard.write(second, "Offer.png", PNG);
    const whileStaging = existsSync(copied);

    await clipboard.settle(second, true);
    expect({
      afterClears,
      copied: existsSync(first),
      later: existsSync(later),
      whileStaging,
    }).toStrictEqual({
      afterClears: true,
      copied: false,
      later: true,
      whileStaging: true,
    });
  });

  it.each([
    ["the older first", [0, 1]],
    ["the newer first", [1, 0]],
  ] as const)(
    "keeps the files the clipboard names when two copies that both reached it settle together, %s, and removes the older copy's",
    async (_order, order) => {
      const { clipboard } = stagings();
      const folders = [clipboard.open(), clipboard.open()] as const;

      await clipboard.write(folders[0], "a.png", PNG);

      const named = await clipboard.write(folders[1], "b.png", PNG);

      await Promise.all(
        order.map(async (at) => {
          await clipboard.settle(folders[at], true);
        })
      );
      expect({
        named: existsSync(named),
        older: existsSync(folders[0]),
      }).toStrictEqual({ named: true, older: false });
    }
  );

  it("keeps the newer copy's files when the older copy, which reached the clipboard before it, settles only after it", async () => {
    const { clipboard } = stagings();
    const older = clipboard.open();
    const newer = clipboard.open();

    await clipboard.write(older, "a.png", PNG);

    const named = await clipboard.write(newer, "b.png", PNG);

    await clipboard.settle(newer, true);
    await clipboard.settle(older, true);
    expect({
      named: existsSync(named),
      older: existsSync(older),
    }).toStrictEqual({ named: true, older: false });
  });

  it("leaves an older copy still staging its files alone when a newer one reaches the clipboard, until it stands back and removes its own", async () => {
    const { clipboard } = stagings();
    const older = clipboard.open();
    const newer = clipboard.open();
    const staging = await clipboard.write(older, "a.png", PNG);
    const named = await clipboard.write(newer, "b.png", PNG);

    await clipboard.settle(newer, true);

    const meanwhile = existsSync(staging);

    await clipboard.settle(older, false);
    expect({
      meanwhile,
      named: existsSync(named),
      older: existsSync(older),
    }).toStrictEqual({ meanwhile: true, named: true, older: false });
  });

  it("knows its own files however a paste spells the temporary folder, and no file beside them", async () => {
    const real = realpathSync.native(
      mkdtempSync(path.join(tmpdir(), "inset-staging-"))
    );

    // macOS keeps temporary files under /var, a link to /private/var: the app is handed one spelling, a paste can name the other.
    const link = `${real}-link`;

    symlinkSync(real, link, "junction");

    const clipboard = createClipboardStaging(link);
    const file = await clipboard.write(clipboard.open(), "Offer.png", PNG);

    expect({
      dragged: clipboard.contains(
        createDragStaging(link).write("item-1", "Offer.png", PNG)
      ),
      other: clipboard.contains(path.join(real, "Offer.png")),
      real: clipboard.contains(realpathSync.native(file)),
      written: clipboard.contains(file),
    }).toStrictEqual({
      dragged: false,
      other: false,
      real: true,
      written: true,
    });
  });

  it("is no dragged copy, so a file pasted from the clipboard into another entry is not skipped as a drag back onto the shelf", async () => {
    const { clipboard, drags } = stagings();
    const copied = await clipboard.write(clipboard.open(), "Offer.png", PNG);

    expect({
      copied: drags.contains(copied),
      dragged: drags.contains(drags.write("item-1", "Offer.png", PNG)),
    }).toStrictEqual({ copied: false, dragged: true });
  });

  it("removes only its own files when a copy never reaches the clipboard, so the clipboard's files stay", async () => {
    const { clipboard } = stagings();
    const first = clipboard.open();
    const copied = await clipboard.write(first, "floor plan.png", PNG);

    await clipboard.settle(first, true);

    const refused = clipboard.open();

    await clipboard.write(refused, "Offer.png", PNG);
    await clipboard.settle(refused, false);
    expect({
      copied: existsSync(copied),
      refused: existsSync(refused),
    }).toStrictEqual({ copied: true, refused: false });
  });

  it("keeps a copy still on its way when the one before it reaches the clipboard, and clears the files an earlier session left with the first copy that does", async () => {
    const { clipboard, temp } = stagings();
    const earlier = createClipboardStaging(temp);
    const left = earlier.open();

    await earlier.write(left, "Old.png", PNG);
    await earlier.settle(left, true);

    const first = clipboard.open();
    const second = clipboard.open();

    await clipboard.write(first, "floor plan.png", PNG);

    const waiting = await clipboard.write(second, "Offer.png", PNG);

    await clipboard.settle(first, true);

    const afterFirst = { left: existsSync(left), waiting: existsSync(waiting) };

    await clipboard.settle(second, true);
    expect({
      afterFirst,
      first: existsSync(first),
      waiting: existsSync(waiting),
    }).toStrictEqual({
      afterFirst: { left: false, waiting: true },
      first: false,
      waiting: true,
    });
  });
});
