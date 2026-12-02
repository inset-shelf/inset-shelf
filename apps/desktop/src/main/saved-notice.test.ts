import { once } from "node:events";

import { ItemIdSchema } from "@shared/shelf";
import { describe, expect, it } from "vite-plus/test";

import { NOT_ADDED, savedNotice } from "./saved-notice";
import type { WriteResult } from "./shelf-store";

const ITEM = ItemIdSchema.parse("3f1c2b9e-4a7d-4e21-9b0c-5d8e6f7a1b01");

const TITLE = "Saved to Inbox";

describe(savedNotice, () => {
  it("says nothing until the disk holds the item", async () => {
    const disk = new EventTarget();
    const said: string[] = [];

    const written = (async (): Promise<WriteResult> => {
      await once(disk, "written");

      return { ok: true };
    })();

    const saying = (async () => {
      const notice = await savedNotice({ item: ITEM, title: TITLE, written });

      said.push(notice.title);
    })();

    await Promise.resolve();
    await Promise.resolve();

    expect(said).toStrictEqual([]);

    disk.dispatchEvent(new Event("written"));
    await saying;

    expect(said).toStrictEqual([TITLE]);
  });

  it("says where the item went, with its link, once it is written", async () => {
    await expect(
      savedNotice({
        item: ITEM,
        title: TITLE,
        written: Promise.resolve({ ok: true }),
      })
    ).resolves.toStrictEqual({
      item: ITEM,
      title: TITLE,
      tone: "done",
      type: "notified",
    });
  });

  it("says why instead when the disk refuses the write", async () => {
    await expect(
      savedNotice({
        item: ITEM,
        title: TITLE,
        written: Promise.resolve({ message: "The disk is full.", ok: false }),
      })
    ).resolves.toStrictEqual({
      title: "The disk is full.",
      tone: "failed",
      type: "notified",
    });
  });

  it("says nothing was added when the shelf took no item", async () => {
    await expect(
      savedNotice({
        item: null,
        title: TITLE,
        written: Promise.resolve({ ok: true }),
      })
    ).resolves.toStrictEqual({
      title: NOT_ADDED,
      tone: "failed",
      type: "notified",
    });
  });
});
