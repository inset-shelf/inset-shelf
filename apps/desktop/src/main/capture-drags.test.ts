import { mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vite-plus/test";

import { createCaptureDrags } from "./capture-drags";

describe(createCaptureDrags, () => {
  it("knows a dragged copy however its path is spelled, as macOS names a temp file under /var and /private/var", () => {
    const folder = mkdtempSync(path.join(tmpdir(), "capture-drags-"));
    const file = path.join(folder, "Screenshot.png");
    const link = path.join(folder, "linked");

    writeFileSync(file, "png");
    symlinkSync(folder, link);

    const drags = createCaptureDrags();

    drags.add(path.join(link, "Screenshot.png"));

    expect({
      other: drags.holds([path.join(folder, "Other.png")]),
      real: drags.holds([file]),
      spelled: drags.holds([path.join(link, "Screenshot.png")]),
    }).toStrictEqual({ other: false, real: true, spelled: true });
  });
});
