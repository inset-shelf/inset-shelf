import type { HexColor, ItemColor, ShelfItem } from "./shelf";

/** One colour per tag, used by the native menu swatches and the item cards. */
export const COLOR_HEX: Record<ItemColor, string> = {
  blue: "#3b82f6",
  gray: "#9ca3af",
  green: "#22c55e",
  orange: "#f97316",
  purple: "#a855f7",
  red: "#ef4444",
  yellow: "#eab308",
};

export const isHexColor = (color: string): color is HexColor =>
  color.startsWith("#");

/** Hue in degrees, saturation and lightness from 0 to 1, of a `#rrggbb` colour. */
export const toHsl = (hex: string) => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map(
    (at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255
  );

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const range = max - min;
  const l = (max + min) / 2;

  if (range === 0) {
    return { h: 0, l, s: 0 };
  }

  const s = range / (1 - Math.abs(2 * l - 1));

  if (max === r) {
    return { h: (((g - b) / range + 6) * 60) % 360, l, s };
  }

  return {
    h: (max === g ? (b - r) / range + 2 : (r - g) / range + 4) * 60,
    l,
    s,
  };
};

/** Of `hues`, the one nearest a colour's hue, the first on a tie; `grey` for a colour with little colour in it. */
export const nearestHue = <Hue extends string, Grey extends string>(
  hex: string,
  hues: readonly Hue[],
  hexOf: (hue: Hue) => string,
  grey: Grey
): Hue | Grey => {
  const { h, l, s } = toHsl(hex);

  if (s < 0.15 || l < 0.1 || l > 0.95) {
    return grey;
  }

  let nearest: Hue | null = null;
  let distance = Infinity;

  for (const hue of hues) {
    const apart = Math.abs(toHsl(hexOf(hue)).h - h);
    const away = Math.min(apart, 360 - apart);

    if (away < distance) {
      nearest = hue;
      distance = away;
    }
  }

  return nearest ?? grey;
};

type Tagged = Pick<ShelfItem, "color" | "customColor">;

/** An item's colour as it was chosen: a custom one over the preset kept beside it. */
export const tagOf = (item: Tagged): ItemColor | HexColor | null =>
  item.customColor ?? item.color;

/** A colour tag as `#rrggbb`: a preset's own hex, or the custom colour itself. */
export const hexOfTag = (tag: ItemColor | HexColor | null): string | null => {
  if (tag === null) {
    return null;
  }

  return isHexColor(tag) ? tag : COLOR_HEX[tag];
};

export const tagHex = (item: Tagged): string | null => hexOfTag(tagOf(item));
