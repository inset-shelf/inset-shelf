import { describe, expect, it } from "vite-plus/test";

import {
  createLaunchUpdateCheck,
  updatePromptText,
} from "./launch-update-check";

describe(createLaunchUpdateCheck, () => {
  it("offers the version a launch check found, once", () => {
    const launch = createLaunchUpdateCheck();

    launch.begin();
    expect(launch.active()).toBeTruthy();
    expect(launch.observe({ kind: "checking" })).toBeNull();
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

    launch.begin();
    expect(launch.observe(state)).toBeNull();
    expect(launch.active()).toBeFalsy();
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
});
