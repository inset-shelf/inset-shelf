/** Details' Attachments as Tab finds them on the page: every tile's stops, then the pin labels' under all of them. */
export interface TileStops<Stop> {
  /** Each tile's stops in turn: the tile, then its × when it has one. */
  readonly tiles: readonly (readonly Stop[])[];
  /** Which tiles are pictures with pins. Each has pin labels, and the page shows only `pinned`'s. */
  readonly withPins: readonly number[];
  /** Which tile the pin labels belong to; null when none show. */
  readonly pinned: number | null;
  /** Move pins, then each label. */
  readonly labels: readonly Stop[];
}

/** An end of the pin labels of a picture whose labels the page doesn't show: they have to show before the keyboard can go there. */
export interface HiddenLabels {
  readonly labelsOf: number;
  readonly end: "first" | "last";
}

export type TabTarget<Stop> = { readonly stop: Stop } | HiddenLabels;

/**
 * Where Tab, or Shift+Tab (`back`), goes from `from` so that a picture's pin
 * labels come right after its own tile, whichever way the keyboard moves. On
 * the page they sit under every tile, and a tile takes the labels for its own
 * once the keyboard is on it: left to the page, Tab from a picture went to
 * the next tile and its labels were gone before the keyboard reached them,
 * and Shift+Tab from that tile passed them over. Null where the page's order
 * is already this one.
 */
export const tabTarget = <Stop>(
  { labels, pinned, tiles, withPins }: TileStops<Stop>,
  from: Stop,
  back: boolean
): TabTarget<Stop> | null => {
  const page = [...tiles.flat(), ...labels];
  const end = back ? "last" : "first";

  const order = tiles.flatMap((stops, tile): TabTarget<Stop>[] => {
    const shown = (tile === pinned ? [...stops, ...labels] : stops).map(
      (stop) => ({ stop })
    );

    return tile !== pinned && withPins.includes(tile)
      ? [...shown, { end, labelsOf: tile }]
      : shown;
  });

  const step = back ? -1 : 1;
  const at = order.findIndex((place) => "stop" in place && place.stop === from);
  const next = at === -1 ? undefined : order[at + step];

  return next === undefined ||
    ("stop" in next && next.stop === page[page.indexOf(from) + step])
    ? null
    : next;
};
