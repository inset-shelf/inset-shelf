/** The longest name a folder takes, in bytes: macOS's limit, and inside the 255 characters Windows gives one. */
export const NAME_MAX_BYTES = 255;

const characters = new Intl.Segmenter();

/** As much of `stem` as `bytes` hold, cut between whole characters. */
export const cutTo = (stem: string, bytes: number): string => {
  let kept = "";

  for (const { segment } of characters.segment(stem)) {
    if (Buffer.byteLength(kept + segment) > bytes) {
      break;
    }

    kept += segment;
  }

  return kept;
};

/** `stem` then `end` as one name of `bytes` at most: the stem is cut to fit, the end stays whole. */
export const fitName = (
  stem: string,
  end: string,
  bytes = NAME_MAX_BYTES
): string => `${cutTo(stem, bytes - Buffer.byteLength(end))}${end}`;
