import { describe, expect, it } from "vite-plus/test";

import {
  createAutomaticUpdateCheck,
  createHeldUpdateOffer,
  updatePromptText,
} from "./automatic-update-check";

describe(createAutomaticUpdateCheck, () => {
  it.each(["now", "whenShelfOpens"] as const)(
    "offers the version an automatic check found, once, %s",
    (timing) => {
      const check = createAutomaticUpdateCheck();

      check.begin(timing);
      expect(check.active()).toBeTruthy();
      expect(check.observe({ kind: "checking" })).toBeNull();
      expect(
        check.observe({ kind: "available", version: "0.3.0" })
      ).toStrictEqual({ timing, version: "0.3.0" });
      expect(check.active()).toBeFalsy();
      expect(check.observe({ kind: "available", version: "0.3.0" })).toBeNull();
    }
  );

  it.each([
    { kind: "upToDate" } as const,
    { kind: "error", message: "offline" } as const,
  ])("stays silent when the check ends in $kind", (state) => {
    const check = createAutomaticUpdateCheck();

    check.begin("whenShelfOpens");
    expect(check.observe(state)).toBeNull();
    expect(check.active()).toBeFalsy();
  });

  it("offers what a check after a channel change found, and lets its other notices through", () => {
    const check = createAutomaticUpdateCheck();

    check.begin("now", { quiet: false });
    expect(check.active()).toBeFalsy();
    expect(check.observe({ kind: "checking" })).toBeNull();
    expect(
      check.observe({ kind: "available", version: "0.3.1" })
    ).toStrictEqual({ timing: "now", version: "0.3.1" });

    check.begin("now", { quiet: false });
    expect(check.observe({ kind: "upToDate" })).toBeNull();
    expect(check.observe({ kind: "available", version: "0.3.1" })).toBeNull();
  });

  it("ignores checks the user started", () => {
    const check = createAutomaticUpdateCheck();

    expect(check.observe({ kind: "available", version: "0.3.0" })).toBeNull();
  });
});

describe(createHeldUpdateOffer, () => {
  it("has nothing to offer until a version is held", () => {
    const offer = createHeldUpdateOffer();

    expect(offer.take({ kind: "available", version: "0.3.0" })).toBeNull();
  });

  it("says whether a version is held, until it is taken", () => {
    const offer = createHeldUpdateOffer();

    expect(offer.holds()).toBeFalsy();
    offer.hold("0.3.0");
    expect(offer.holds()).toBeTruthy();
    offer.take({ kind: "available", version: "0.3.0" });
    expect(offer.holds()).toBeFalsy();
  });

  it("replaces a held version with a newer one", () => {
    const offer = createHeldUpdateOffer();

    offer.hold("0.3.0");
    offer.hold("0.4.0");
    expect(offer.take({ kind: "available", version: "0.4.0" })).toBe("0.4.0");
  });

  it("offers nothing once cleared, even when the same version is on offer again", () => {
    const held = createHeldUpdateOffer();

    held.hold("0.3.1");
    held.clear();

    expect(held.holds()).toBeFalsy();
    expect(held.take({ kind: "available", version: "0.3.1" })).toBeNull();
  });

  it("offers a held version once", () => {
    const offer = createHeldUpdateOffer();

    offer.hold("0.3.0");
    expect(offer.take({ kind: "available", version: "0.3.0" })).toBe("0.3.0");
    expect(offer.take({ kind: "available", version: "0.3.0" })).toBeNull();
  });

  it.each([
    { kind: "downloading", percent: 10, version: "0.3.0" } as const,
    { kind: "ready", version: "0.3.0" } as const,
    { kind: "error", message: "offline" } as const,
    { kind: "available", version: "0.4.0" } as const,
  ])("drops a held version once the update is $kind", (state) => {
    const offer = createHeldUpdateOffer();

    offer.hold("0.3.0");
    expect(offer.take(state)).toBeNull();
    expect(offer.take({ kind: "available", version: "0.3.0" })).toBeNull();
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
