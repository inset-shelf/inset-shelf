import { describe, expect, it } from "vite-plus/test";

import { getPlatformChangelogs } from "./changelog";

describe(getPlatformChangelogs, () => {
  it("loads matching grouped releases for macOS and Windows, newest first", () => {
    const { mac, windows } = getPlatformChangelogs();

    expect(mac.length).toBeGreaterThan(0);
    expect(mac.map((release) => release.version)).toStrictEqual(
      windows.map((release) => release.version)
    );

    for (const release of mac) {
      expect(release.groups.length).toBeGreaterThan(0);
    }
  });

  it("strips desktop-only fields like spotlight and raw feedback codes", () => {
    const { mac, windows } = getPlatformChangelogs();

    for (const release of [...mac, ...windows]) {
      expect("spotlight" in release).toBeFalsy();

      for (const group of release.groups) {
        for (const change of group.changes) {
          expect("requestedBy" in change).toBeFalsy();
        }
      }
    }
  });
});
