/**
 * Thrown by a clipboard snapshot that saw the clipboard change while it was read: another app copied
 * something newer, which a put back must leave alone.
 */
export class ClipboardChangedError extends Error {
  constructor() {
    super("The clipboard changed while it was read.");
    this.name = "ClipboardChangedError";
  }
}
