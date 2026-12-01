import { createRequire } from "node:module";

import { describe, expect, it } from "vite-plus/test";

import { newestRelease, nightlyVersion, stableSkipReason } from "./versions.ts";

/** The SemVer compare electron-updater uses to decide what is an update. */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- SAFETY: semver exports compare(a, b) as -1, 0 or 1.
const updaterSemver = createRequire(import.meta.resolve("electron-updater"))(
  "semver"
) as { readonly compare: (a: string, b: string) => number };

const date = new Date("2026-11-30T02:17:00Z");

describe(nightlyVersion, () => {
  it("uses the package version when there is no stable tag yet", () => {
    expect(
      nightlyVersion({ date, packageVersion: "0.3.1", run: 7, tags: [] })
    ).toBe("0.3.1-nightly.20261130.7");
  });

  it("uses the package version when it is ahead of the highest stable tag", () => {
    expect(
      nightlyVersion({
        date,
        packageVersion: "0.4.0",
        run: 12,
        tags: ["v0.1.22", "v0.3.1", "preview", "v0.3.2-nightly.20261129.11"],
      })
    ).toBe("0.4.0-nightly.20261130.12");
  });

  it("takes the next patch when the package version is already tagged", () => {
    expect(
      nightlyVersion({
        date,
        packageVersion: "0.3.1",
        run: 12,
        tags: ["v0.3.1", "v0.1.22", "v0.3.2-nightly.20261129.11"],
      })
    ).toBe("0.3.2-nightly.20261130.12");
  });

  it("takes the next patch of the highest tag when the package version is behind it", () => {
    expect(
      nightlyVersion({
        date,
        packageVersion: "0.2.0",
        run: 3,
        tags: ["v0.1.22", "v0.3.1"],
      })
    ).toBe("0.3.2-nightly.20261130.3");
  });

  it("dates the build in UTC", () => {
    expect(
      nightlyVersion({
        date: new Date("2026-11-30T23:30:00-05:00"),
        packageVersion: "0.3.1",
        run: 3,
        tags: [],
      })
    ).toBe("0.3.1-nightly.20261201.3");
  });

  it("rejects a package version that is not X.Y.Z", () => {
    expect(() =>
      nightlyVersion({ date, packageVersion: "0.3", run: 1, tags: [] })
    ).toThrow("not X.Y.Z");
  });

  it("sorts, for the updater, above the last stable and below the next stable and later nightlies", () => {
    const tags = ["v0.3.1"];

    const tonight = nightlyVersion({
      date,
      packageVersion: "0.3.1",
      run: 12,
      tags,
    });

    const tomorrow = nightlyVersion({
      date: new Date("2026-12-01T02:17:00Z"),
      packageVersion: "0.3.1",
      run: 13,
      tags,
    });

    const ascending = ["0.3.2", tomorrow, "0.3.1", tonight].toSorted(
      updaterSemver.compare
    );

    expect(ascending).toStrictEqual(["0.3.1", tonight, tomorrow, "0.3.2"]);
  });

  it("restarts below the next stable once a stable release is tagged", () => {
    const before = nightlyVersion({
      date,
      packageVersion: "0.3.1",
      run: 12,
      tags: ["v0.3.1"],
    });

    const after = nightlyVersion({
      date,
      packageVersion: "0.3.2",
      run: 13,
      tags: ["v0.3.1", "v0.3.2"],
    });

    expect(updaterSemver.compare(before, "0.3.2")).toBe(-1);
    expect(updaterSemver.compare("0.3.2", after)).toBe(-1);
    expect(updaterSemver.compare(after, "0.3.3")).toBe(-1);
  });
});

describe(newestRelease, () => {
  it("puts a stable release above its own nightlies and below the next ones", () => {
    expect(
      newestRelease([
        "v0.3.2-nightly.20261129.9",
        "v0.3.1",
        "v0.3.2",
        "v0.3.2-nightly.20261130.10",
      ])
    ).toBe("v0.3.2");
    expect(
      newestRelease(["v0.3.2", "v0.3.3-nightly.20261201.11", "v0.3.1"])
    ).toBe("v0.3.3-nightly.20261201.11");
  });

  it("orders nightlies by date, then by run as a number", () => {
    expect(
      newestRelease([
        "v0.3.2-nightly.20261130.9",
        "v0.3.2-nightly.20261130.10",
        "v0.3.2-nightly.20261129.99",
      ])
    ).toBe("v0.3.2-nightly.20261130.10");
  });

  it("skips tags that are not releases, and finds none in an empty list", () => {
    expect(newestRelease(["nightly", "preview", "v0.1.22"])).toBe("v0.1.22");
    expect(newestRelease(["nightly", "0.9.0"])).toBeUndefined();
    expect(newestRelease([])).toBeUndefined();
  });
});

describe(stableSkipReason, () => {
  const tags = ["nightly", "v0.3.1", "v0.4.0-nightly.20261201.25", "v0.4.0"];

  it("releases a bumped version above every published stable", () => {
    expect(
      stableSkipReason({ before: "0.4.0", tags, version: "0.4.1" })
    ).toBeUndefined();
    expect(stableSkipReason({ tags: [], version: "0.1.0" })).toBeUndefined();
  });

  it("skips a push that changed package.json but not the version", () => {
    expect(stableSkipReason({ before: "0.4.1", tags, version: "0.4.1" })).toBe(
      "The version stayed 0.4.1."
    );
  });

  it("skips a version that is already published", () => {
    expect(stableSkipReason({ before: "0.3.9", tags, version: "0.4.0" })).toBe(
      "v0.4.0 is already published."
    );
  });

  it("skips a version at or below the newest stable, whatever the nightlies", () => {
    expect(stableSkipReason({ before: "0.4.0", tags, version: "0.3.5" })).toBe(
      "0.3.5 isn't above the newest stable release, v0.4.0."
    );
    expect(
      stableSkipReason({
        tags: ["v0.4.0", "v0.5.0-nightly.20261201.3"],
        version: "0.4.1",
      })
    ).toBeUndefined();
  });

  it("skips a version below the one before the push, even when that one never published", () => {
    expect(stableSkipReason({ before: "0.5.0", tags, version: "0.4.1" })).toBe(
      "0.4.1 is below 0.5.0, the version before this push."
    );
  });

  it("rejects a version that is not X.Y.Z", () => {
    expect(() => stableSkipReason({ tags, version: "v0.4.1" })).toThrow(
      "not X.Y.Z"
    );
  });
});
