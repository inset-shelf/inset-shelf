/** The shelf's menu (menus.tsx PointerMenu), and the button that opened it. */
export interface ShownMenu<Button> {
  readonly open: boolean;
  /** Null when a right-click opened it. */
  readonly opener: Button | null;
}

/**
 * Whether a press lands on the button that opened the open menu. The menu
 * opens at an anchor, so that button is not its trigger to the menu
 * library, which took the press for one outside: the menu closed, and the
 * button's click opened it again. The press is the button's own, and its
 * click closes the menu, as a menu's own trigger does.
 */
export const pressesOpener = <Button>(
  menu: ShownMenu<Button>,
  pressed: Button | null
): boolean => menu.open && menu.opener !== null && pressed === menu.opener;
