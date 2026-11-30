import { describe, expect, it } from "vite-plus/test";

import {
  createLaunchUpdateCheck,
  updatePromptText,
} from "./launch-update-check";

describe(createLaunchUpdateCheck, () => {
  it("offers the version a launch check found, once", () => {
    const launch = createLaunchUpdateCheck();

    launch.begin({ quiet: true });
    expect(launch.active()).toBeTruthy();
    expect(launch.observe({ channel: "stable", kind: "checking" })).toBeNull();
    expect(launch.observe({ kind: "available", version: "0.3.0" })).toBe(
      "0.3.0"
    );
    expect(launch.active()).toBeFalsy();
    expect(launch.observe({ kind: "available", version: "0.3.0" })).toBeNull();
  });

  it.each([
    { kind: "upToDate" } as const,
    { kind: "error", message: "offline" } as const,
  ])("stays silent when the check ends in $kind", (state) => {
    const launch = createLaunchUpdateCheck();

    launch.begin({ quiet: true });
    expect(launch.observe(state)).toBeNull();
    expect(launch.active()).toBeFalsy();
  });

  it("offers what a check after a channel change found, and lets its other notices through", () => {
    const launch = createLaunchUpdateCheck();

    launch.begin({ quiet: false });
    expect(launch.active()).toBeFalsy();
    expect(launch.observe({ channel: "stable", kind: "checking" })).toBeNull();
    expect(launch.observe({ kind: "available", version: "0.3.1" })).toBe(
      "0.3.1"
    );

    launch.begin({ quiet: false });
    expect(launch.observe({ kind: "upToDate" })).toBeNull();
    expect(launch.observe({ kind: "available", version: "0.3.1" })).toBeNull();
  });

  it("ignores checks the user started", () => {
    const launch = createLaunchUpdateCheck();

    expect(launch.observe({ kind: "available", version: "0.3.0" })).toBeNull();
  });
});

describe(updatePromptText, () => {
  it("names both versions and both choices", () => {
    const text = updatePromptText("0.2.0", "0.3.0");

    expect(text.message).toContain("0.3.0");
    expect(text.detail).toContain("0.2.0");
    expect(text.buttons).toStrictEqual([
      "Update",
      "Continue with Current Version",
    ]);
  });

  it("offers the stable release that ends a nightly as an update", () => {
    expect(
      updatePromptText("0.3.2-nightly.20261130.1", "0.3.2").buttons[0]
    ).toBe("Update");
  });

  it("calls an older stable version a switch, not an update", () => {
    const text = updatePromptText("0.3.2-nightly.20261130.1", "0.3.1");

    expect(text.message).toBe("Stable version 0.3.1 is available");
    expect(text.detail).toContain(
      "older than your nightly version 0.3.2-nightly.20261130.1"
    );
    expect(text.buttons).toStrictEqual([
      "Switch to Stable",
      "Continue with Current Version",
    ]);
  });
});
