/** Details' Attachments as Tab finds them on the page: every tile's stops, then the pin labels' under all of them. */
export interface TileStops<Stop> {
  /** Each tile's stops in turn: the tile, then its × when it has one. */
  readonly tiles: readonly (readonly Stop[])[];
  /** Which tile the pin labels belong to; null when none show. */
  readonly pinned: number | null;
  /** Move pins, then each label. */
  readonly labels: readonly Stop[];
}

/**
 * Where Tab, or Shift+Tab (`back`), goes from `from` so that a picture's pin
 * labels come right after its own tile. On the page they sit under every
 * tile, and a tile takes the labels for its own once the keyboard is on it:
 * left to the page, Tab from a picture went to the next tile and its labels
 * were gone before the keyboard reached them. Null where the page's order is
 * already this one.
 */
export const tabTarget = <Stop>(
  { labels, pinned, tiles }: TileStops<Stop>,
  from: Stop,
  back: boolean
): Stop | null => {
  const page = [...tiles.flat(), ...labels];

  const order = tiles.flatMap((stops, tile) =>
    tile === pinned ? [...stops, ...labels] : stops
  );

  const step = back ? -1 : 1;
  const at = order.indexOf(from);
  const next = at === -1 ? undefined : order[at + step];

  return next === undefined || next === page[page.indexOf(from) + step]
    ? null
    : next;
};
