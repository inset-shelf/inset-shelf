import { describe, expect, it } from "vite-plus/test";

import { macShotTimes, shotFromFront } from "./shot-taken";

const EVENING = new Date(2026, 11, 5, 19, 21, 3).getTime();
const AFTER_MIDNIGHT = new Date(2026, 11, 5, 0, 21, 3).getTime();

describe(macShotTimes, () => {
  it("reads a 24-hour name once, in any language", () => {
    expect(
      macShotTimes("/Users/a/Desktop/Screenshot 2026-12-05 at 19.21.03.png")
    ).toStrictEqual([EVENING]);
    expect(
      macShotTimes("Bildschirmfoto 2026-12-05 um 19.21.03.png")
    ).toStrictEqual([EVENING]);
  });

  it("reads a 12-hour name both ways", () => {
    expect(macShotTimes("Screenshot 2026-12-05 at 7.21.03 PM.png")).toContain(
      EVENING
    );
    expect(macShotTimes("Screenshot 2026-12-05 at 12.21.03 AM.png")).toContain(
      AFTER_MIDNIGHT
    );
  });

  it("says nothing for a name without the time", () => {
    expect(macShotTimes("Shot.png")).toStrictEqual([]);
  });
});

describe(shotFromFront, () => {
  it("trusts the clipboard and Windows files", () => {
    expect(shotFromFront(null, EVENING + 60_000, "darwin")).toBeTruthy();
    expect(shotFromFront("Shot.png", EVENING, "win32")).toBeTruthy();
  });

  it("trusts a macOS file only while it is fresh", () => {
    const file = "Screenshot 2026-12-05 at 19.21.03.png";

    expect(shotFromFront(file, EVENING + 1500, "darwin")).toBeTruthy();
    expect(shotFromFront(file, EVENING + 6000, "darwin")).toBeFalsy();
    expect(shotFromFront("Shot.png", EVENING, "darwin")).toBeFalsy();
  });

  it("trusts a fresh evening screenshot with a 12-hour name", () => {
    expect(
      shotFromFront(
        "Screenshot 2026-12-05 at 7.21.03 PM.png",
        EVENING + 1500,
        "darwin"
      )
    ).toBeTruthy();
  });

  it("doesn't trust a late screenshot just after midnight, nor one from the future", () => {
    const file = "Screenshot 2026-12-05 at 12.21.03 AM.png";

    expect(shotFromFront(file, AFTER_MIDNIGHT + 6000, "darwin")).toBeFalsy();
    expect(shotFromFront(file, AFTER_MIDNIGHT - 5000, "darwin")).toBeFalsy();
  });
});
