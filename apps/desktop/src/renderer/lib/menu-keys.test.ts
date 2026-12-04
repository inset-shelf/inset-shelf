import { describe, expect, it } from "vite-plus/test";

import { holdFieldInMenu, holdMenuOpen, onMenusOpen } from "./menu-keys";

describe(holdFieldInMenu, () => {
  it("lets main run its keys while a field in an open menu takes them, and holds them back again after", () => {
    const told: boolean[] = [];

    onMenusOpen((open) => {
      told.push(open);
    });

    const closeMenu = holdMenuOpen();
    const closeField = holdFieldInMenu();

    closeField();
    closeField();
    closeMenu();

    expect(told).toStrictEqual([true, false, true, false]);
  });

  it("tells main nothing when the field closes after its menu", () => {
    const told: boolean[] = [];

    onMenusOpen((open) => {
      told.push(open);
    });

    const closeMenu = holdMenuOpen();
    const closeField = holdFieldInMenu();

    closeMenu();
    closeField();

    expect(told).toStrictEqual([true, false]);
  });
});
