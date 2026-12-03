import { describe, expect, it } from "vite-plus/test";

import { pressesOpener } from "./menu-opener";

const DETAILS_MORE = { name: "details' ⋯" };
const ROW_MORE = { name: "a row's ⋯" };

describe(pressesOpener, () => {
  it("takes a press on the button that opened the open menu for that button's, so its click closes the menu", () => {
    expect(
      pressesOpener({ open: true, opener: DETAILS_MORE }, DETAILS_MORE)
    ).toBeTruthy();
  });

  it("leaves a press on another button outside the menu, so that button opens its own", () => {
    expect(
      pressesOpener({ open: true, opener: DETAILS_MORE }, ROW_MORE)
    ).toBeFalsy();
  });

  it("leaves every press outside a menu a right-click opened", () => {
    expect(pressesOpener({ open: true, opener: null }, ROW_MORE)).toBeFalsy();
    expect(pressesOpener({ open: true, opener: null }, null)).toBeFalsy();
  });

  it("leaves a press on no button outside the menu", () => {
    expect(
      pressesOpener({ open: true, opener: DETAILS_MORE }, null)
    ).toBeFalsy();
  });

  it("lets the button open the menu again once it has closed", () => {
    expect(
      pressesOpener({ open: false, opener: DETAILS_MORE }, DETAILS_MORE)
    ).toBeFalsy();
  });
});
