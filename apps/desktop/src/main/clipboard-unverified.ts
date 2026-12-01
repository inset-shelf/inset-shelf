/**
 * Thrown by a clipboard read that couldn't be checked against the clipboard's change counter (the helper
 * couldn't run, or the system had no counter to give). Without it, the private-mark check and the data
 * read can't be known to be one copy, so the read is refused rather than trusted.
 */
export class UnverifiedClipboardError extends Error {
  constructor() {
    super("The clipboard couldn't be checked for a change while it was read.");
    this.name = "UnverifiedClipboardError";
  }
}
