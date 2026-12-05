import { describe, expect, it } from "vite-plus/test";

import { macShotTaken, shotFromFront } from "./shot-taken";

const TAKEN = new Date(2026, 11, 5, 19, 21, 3).getTime();

describe(macShotTaken, () => {
  it("reads when the screenshot was taken from its name, in any language", () => {
    expect(
      macShotTaken("/Users/a/Desktop/Screenshot 2026-12-05 at 19.21.03.png")
    ).toBe(TAKEN);
    expect(macShotTaken("Bildschirmfoto 2026-12-05 um 19.21.03.png")).toBe(
      TAKEN
    );
  });

  it("says nothing for a name without the time", () => {
    expect(macShotTaken("Shot.png")).toBeNull();
  });
});

describe(shotFromFront, () => {
  const file = "Screenshot 2026-12-05 at 19.21.03.png";

  it("trusts the clipboard and Windows files", () => {
    expect(shotFromFront(null, TAKEN + 60_000, "darwin")).toBeTruthy();
    expect(shotFromFront("Shot.png", TAKEN, "win32")).toBeTruthy();
  });

  it("trusts a macOS file only while it is fresh", () => {
    expect(shotFromFront(file, TAKEN + 1500, "darwin")).toBeTruthy();
    expect(shotFromFront(file, TAKEN + 6000, "darwin")).toBeFalsy();
    expect(shotFromFront("Shot.png", TAKEN, "darwin")).toBeFalsy();
  });
});
