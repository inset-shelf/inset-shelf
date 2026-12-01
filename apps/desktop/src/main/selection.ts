import { ClipboardChangedError } from "./clipboard-changed";
import { ConcealedClipboardError } from "./clipboard-privacy";
import { UnverifiedClipboardError } from "./clipboard-unverified";

/** What a copy of the selection put on the clipboard, all from one read: "" for any part it hasn't. */
export interface CopiedSelection {
  readonly text: string;
  readonly html: string;
  /** The address of the page the text was copied from, as browsers note it beside the text. */
  readonly source: string;
  /** The paths of the files the app copied, as Explorer and Finder copy a selected file; empty for none. */
  readonly files: readonly string[];
}

/** S is whatever the clipboard returns as a full copy of its content; it only goes back in. */
export interface SelectionDeps<S> {
  /**
   * Throws ConcealedClipboardError on a private clipboard, ClipboardChangedError when it changed while read,
   * UnverifiedClipboardError when it couldn't be checked for a change.
   */
  readonly snapshot: () => Promise<S>;
  readonly restore: (snapshot: S) => Promise<void>;
  readonly clear: () => void;
  /**
   * The copied text, HTML, source page and files, from one read checked for the private marks, so none of
   * them can come from a newer copy than the check saw. Throws ConcealedClipboardError on a private
   * selection, UnverifiedClipboardError when the read couldn't be checked for a change; "" text and no
   * files when the clipboard changed while it was read.
   */
  readonly readSelection: () => Promise<CopiedSelection>;
  /** Sends the copy shortcut to the app in front. */
  readonly copy: () => void;
  /** The id of the window in front, to tell whether focus moved before the copy; null when unknown. */
  readonly front: () => Promise<number | null>;
  /** Whether the clipboard still holds `snapshot`, unchanged since it was read; false when that can't be told. */
  readonly unchanged: (snapshot: S) => Promise<boolean>;
  /**
   * Whether the clipboard, read as `current`, holds `saved`'s content again: put back, or still empty for an
   * empty one. It judges that read and makes none of its own, which a hold starting meanwhile would spoil.
   */
  readonly holds: (saved: S, current: S) => Promise<boolean>;
  /** The plain text and HTML in a snapshot, "" for either it hasn't. */
  readonly content: (snapshot: S) => Promise<{
    readonly html: string;
    readonly text: string;
  }>;
  /** False for a read made while another app had the clipboard open: Electron hands back formats with nothing in them. */
  readonly readable: (snapshot: S) => boolean;
  /** Whether two snapshots hold the same content, format by format. */
  readonly same: (a: S, b: S) => Promise<boolean>;
  readonly now: () => number;
  readonly wait: (ms: number) => Promise<void>;
}

const POLL_MS = 25;

const NOTHING_COPIED: CopiedSelection = {
  files: [],
  html: "",
  source: "",
  text: "",
};

const POLL_LIMIT = 20;

/**
 * While another app has the clipboard open, Windows lets a write do nothing
 * without an error (the clipboard keeps the copied selection), and a read
 * takes about 350 ms and comes back as one empty text. Putting the clipboard
 * back is checked, and a hold is waited out for up to ten seconds after the
 * copy, unless a newer copy has superseded the capture. The capture ends as
 * soon as the hold does; holds of four seconds were seen on Windows.
 */
const RESTORE_DEADLINE_MS = 10_000;
const RESTORE_RETRY_MS = 250;

/** How long the capture waits for a clipboard another app holds, before leaving it alone. */
const SNAPSHOT_WAIT_MS = 1000;
const SNAPSHOT_RETRY_MS = 100;

/**
 * How the capture ended. `restored`: the clipboard holds again what it held.
 * `unchecked`: another app still held the clipboard when time ran out, so
 * whether it was put back couldn't be read.
 */
interface PutBackResult {
  readonly restored: boolean;
  readonly unchecked: boolean;
}

export type SelectionResult =
  | (PutBackResult & {
      readonly kind: "text";
      readonly text: string;
      /** Null when the app put no HTML on the clipboard. */
      readonly html: string | null;
      /** Null when the app noted no page. */
      readonly source: string | null;
    })
  /** Files selected in Explorer or Finder: saved as dropping them on the shelf would. */
  | (PutBackResult & {
      readonly kind: "files";
      readonly paths: readonly string[];
    })
  | (PutBackResult & { readonly kind: "none" })
  /** The window in front changed before the copy could be sent, so nothing was copied and the clipboard was left alone. */
  | (PutBackResult & { readonly kind: "moved" })
  /** Another app held the clipboard, so the selection couldn't be copied. Left alone if it held it from the start. */
  | (PutBackResult & { readonly kind: "busy" })
  /**
   * A password manager's private copy was met, so the capture stopped at once. `original`: the clipboard
   * it started with (left alone); `selection`: the copied selection (not captured).
   */
  | (PutBackResult & {
      readonly kind: "concealed";
      readonly which: "original" | "selection";
    })
  /**
   * The clipboard couldn't be checked for a change while it was read (no change counter), so nothing read
   * from it can be known free of a private copy: the capture stopped, as for a private clipboard.
   */
  | (PutBackResult & {
      readonly kind: "unverified";
      readonly which: "original" | "selection";
    });

/** The read errors that end the capture at once: "concealed" or "unverified", else null. */
const refusal = (error: Error): "concealed" | "unverified" | null => {
  if (error instanceof ConcealedClipboardError) {
    return "concealed";
  }

  return error instanceof UnverifiedClipboardError ? "unverified" : null;
};

/** What the capture copied, to judge the clipboard after it by. */
type Copied = Pick<CopiedSelection, "files" | "html" | "text">;

/** A failed read is no snapshot, except for a private or unverifiable clipboard, which ends the capture. */
const orNull = (error: Error): null => {
  if (refusal(error) !== null) {
    throw error;
  }

  return null;
};

/** As orNull, but a clipboard that changed while it was read holds a newer copy, never to be put back over. */
const newerOrNull = (error: Error): "newer" | null =>
  error instanceof ClipboardChangedError ? "newer" : orNull(error);

/** A snapshot that could be read, waiting for another app to let go of the clipboard; null if it doesn't by `until`. */
const readSnapshot = async <S>(
  deps: SelectionDeps<S>,
  until: number,
  retryMs: number
): Promise<S | null> => {
  const snapshot = await deps.snapshot().catch(orNull);

  if (snapshot !== null && deps.readable(snapshot)) {
    return snapshot;
  }

  if (deps.now() >= until) {
    return null;
  }

  await deps.wait(retryMs);

  return await readSnapshot(deps, until, retryMs);
};

/**
 * As readSnapshot, but a read that saw the clipboard change on the way is never retried into a snapshot to
 * judge: another app copied something newer, which is all a put back needs to know to leave it alone.
 */
const readUnlessNewer = async <S>(
  deps: SelectionDeps<S>,
  until: number,
  retryMs: number
): Promise<S | "newer" | null> => {
  const read = await deps
    .snapshot()
    .then((snapshot) => ({ snapshot }))
    .catch(newerOrNull);

  if (read === "newer") {
    return "newer";
  }

  if (read !== null && deps.readable(read.snapshot)) {
    return read.snapshot;
  }

  if (deps.now() >= until) {
    return null;
  }

  await deps.wait(retryMs);

  return await readUnlessNewer(deps, until, retryMs);
};

/** Whether a read holds a copy: text, or files, which Explorer copies without text. */
const holdsCopy = (copied: CopiedSelection): boolean =>
  copied.text !== "" || copied.files.length > 0;

/**
 * Waits for the copied text or files. Nothing there yet is waited for a
 * moment (the app is still copying, or nothing was selected); a clipboard
 * another app holds, which reads as nothing too, is waited for until `until`.
 */
const pollText = async <S>(
  deps: SelectionDeps<S>,
  quietUntil: number,
  until: number
): Promise<{ readonly held: boolean; readonly copied: CopiedSelection }> => {
  // A read that meets a private selection throws ConcealedClipboardError out of here.
  await deps.wait(POLL_MS);

  const copied = await deps.readSelection();

  if (holdsCopy(copied)) {
    return { copied, held: false };
  }

  const snapshot = await deps.snapshot().catch(orNull);
  const held = snapshot !== null && !deps.readable(snapshot);

  // The text read may have run into a hold that has ended since: read once more.
  if (!held) {
    const again = await deps.readSelection();

    if (holdsCopy(again)) {
      return { copied: again, held: false };
    }
  }

  if (deps.now() >= (held ? until : quietUntil)) {
    return { copied: NOTHING_COPIED, held };
  }

  return await pollText(deps, quietUntil, until);
};

/**
 * Whether the clipboard still lists the files the capture read; trivially so for a capture of text. Read
 * as the selection is, checked for the private marks: a private clipboard ends the restore as one does
 * there, and a clipboard that changed while it was read lists no files, so it is a newer copy.
 */
const stillCopied = async <S>(
  deps: SelectionDeps<S>,
  files: readonly string[]
): Promise<boolean> => {
  if (files.length === 0) {
    return true;
  }

  const now =
    (await deps
      .readSelection()
      .then((read) => read.files)
      .catch(orNull)) ?? [];

  return (
    now.length === files.length && now.every((file, at) => file === files[at])
  );
};

/** The last name in a path, whichever way it is separated. */
const nameOf = (file: string): string =>
  file.split(/[\\/]+/u).findLast((part) => part !== "") ?? "";

/**
 * Whether the text beside the files is only their names, as Finder copies a
 * selected file, with or without its extension, or nothing. Any other text
 * was selected in an app that put a file URL next to it: the text is the
 * selection.
 */
const namesTheFiles = (text: string, files: readonly string[]): boolean => {
  const lines = new Set(
    text
      .split(/\r?\n/u)
      .map((line) => line.trim())
      .filter((line) => line !== "")
  );

  if (lines.size === 0) {
    return true;
  }

  const names = files.map(nameOf);
  const stems = names.map((name) => name.replace(/\.[^.]+$/u, ""));

  return [names, stems].some(
    (spelled) =>
      [...lines].every((line) => spelled.includes(line)) &&
      spelled.every((name) => lines.has(name))
  );
};

type Baseline<S> =
  /** The clipboard as the capture left it, to tell a newer copy apart later. */
  | { readonly kind: "read"; readonly snapshot: S }
  /** It couldn't be read at all, though it still lists any files the capture read: one try to put back, without retries. */
  | { readonly kind: "unread" }
  /** Another app copied something newer meanwhile: it is left alone. */
  | { readonly kind: "newer" }
  /** Another app held the clipboard until time ran out. */
  | { readonly kind: "held" };

/**
 * The clipboard right after the capture. A read under a hold says nothing:
 * what comes back after the hold is the capture only if it is exactly what
 * was copied, text and HTML, or the same files; anything else is a newer
 * copy to leave alone. Files carry no text or HTML to tell a newer copy by,
 * so their list is read again, whether the first read held or not.
 */
const baseline = async <S>(
  deps: SelectionDeps<S>,
  copied: Copied,
  until: number
): Promise<Baseline<S>> => {
  const read = await deps
    .snapshot()
    .then((snapshot) => ({ snapshot }))
    .catch(newerOrNull);

  if (read === "newer") {
    return { kind: "newer" };
  }

  // Unread, a newer copy of files is still told apart by their list, and left alone when the list differs or can't be read.
  if (read === null) {
    return (await stillCopied(deps, copied.files))
      ? { kind: "unread" }
      : { kind: "newer" };
  }

  const first = read.snapshot;

  if (deps.readable(first)) {
    return (await stillCopied(deps, copied.files))
      ? { kind: "read", snapshot: first }
      : { kind: "newer" };
  }

  // A change seen on any retry is a newer copy too: the restore ends here, whatever a later read holds.
  const later = await readUnlessNewer(deps, until, RESTORE_RETRY_MS);

  if (later === "newer") {
    return { kind: "newer" };
  }

  if (later === null) {
    return { kind: "held" };
  }

  // Judged from that one read: a second read could fall under a hold that starts meanwhile.
  const { html, text } = await deps.content(later);

  return text === copied.text &&
    html === copied.html &&
    (await stillCopied(deps, copied.files))
    ? { kind: "read", snapshot: later }
    : { kind: "newer" };
};

/** What the clipboard holds now: put back, still the capture, something newer, or unreadable until time ran out. */
type Look = "restored" | "unchanged" | "changed" | "held";

const look = async <S>(
  deps: SelectionDeps<S>,
  saved: S,
  copied: S | null,
  until: number
): Promise<Look> => {
  const current = await readUnlessNewer(deps, until, RESTORE_RETRY_MS);

  // The clipboard changed while it was looked at: something newer is there, never written over.
  if (current === "newer") {
    return "changed";
  }

  if (current === null) {
    return "held";
  }

  if (await deps.holds(saved, current)) {
    return "restored";
  }

  // Without the clipboard as the capture left it, a newer copy can't be told apart: treated as one.
  if (copied === null) {
    return "changed";
  }

  return (await deps.same(copied, current).catch(() => false))
    ? "unchanged"
    : "changed";
};

/** Another app held the clipboard from the capture until time ran out: the put back was never tried. */
const NOT_TRIED: PutBackResult = { restored: false, unchecked: false };

const ENDED: Readonly<Record<Look, PutBackResult>> = {
  changed: { restored: false, unchecked: false },
  held: { restored: false, unchecked: true },
  restored: { restored: true, unchecked: false },
  unchanged: { restored: false, unchecked: false },
};

/**
 * Puts the clipboard back and checks it took, waiting out another app's
 * hold before each look. It tries again while the clipboard is still as the
 * capture left it, and never replaces a newer copy.
 */
const putBack = async <S>(
  deps: SelectionDeps<S>,
  saved: S,
  copied: S | null,
  until: number
): Promise<PutBackResult> => {
  try {
    await deps.restore(saved);
  } catch {
    // A write that failed is one more try; the look says what it left.
  }

  const after = await look(deps, saved, copied, until);

  if (after !== "unchanged" || deps.now() >= until) {
    return ENDED[after];
  }

  await deps.wait(RESTORE_RETRY_MS);

  const before = await look(deps, saved, copied, until);

  if (before !== "unchanged") {
    return ENDED[before];
  }

  return await putBack(deps, saved, copied, until);
};

/** Puts the clipboard back after the capture: judged from what it holds right after the copy. */
const restoreAfter = async <S>(
  deps: SelectionDeps<S>,
  saved: S,
  copied: Copied,
  until: number
): Promise<PutBackResult> => {
  const left = await baseline(deps, copied, until);

  switch (left.kind) {
    case "read": {
      return await putBack(deps, saved, left.snapshot, until);
    }

    case "unread": {
      return await putBack(deps, saved, null, until);
    }

    case "newer": {
      return ENDED.changed;
    }

    case "held": {
      return NOT_TRIED;
    }

    default: {
      return NOT_TRIED;
    }
  }
};

/** One write putting `saved` back over a private selection, and whether one look then finds it there. */
const putBackOnce = async <S>(
  deps: SelectionDeps<S>,
  saved: S
): Promise<boolean> => {
  try {
    await deps.restore(saved);

    const current = await deps.snapshot();

    return deps.readable(current) && (await deps.holds(saved, current));
  } catch {
    // A failed write, or a clipboard still private: the private selection may still be there.
    return false;
  }
};

/**
 * Why the copy mustn't be sent now, or null. The snapshot can take a while (another app's hold, the counter
 * helper starting): if the user moved to another window meanwhile, the copy would take that window's
 * selection instead. And another app may have copied meanwhile: clearing would erase that newer copy, and
 * the restore would put the older snapshot back over it. Either way the capture ends without a write.
 *
 * Both are checked over the same moment, right before the copy: the counter query and the window lookup run
 * together, the lookup started last, so neither can go stale while the other is awaited. Neither system has
 * a way to check both at once, so a change in the few milliseconds after the faster one answers can't be seen.
 */
const beforeCopy = async <S>(
  deps: SelectionDeps<S>,
  saved: S,
  frontAtStart: Promise<number | null>
): Promise<SelectionResult | null> => {
  const still = deps.unchanged(saved).catch(() => false);
  const front = deps.front().catch(() => null);

  const [started, current, unchanged] = await Promise.all([
    frontAtStart,
    front,
    still,
  ]);

  if (started !== null && current !== null && started !== current) {
    return { kind: "moved", restored: true, unchecked: false };
  }

  if (!unchanged) {
    return { kind: "busy", restored: true, unchecked: false };
  }

  return null;
};

/**
 * Copies the selection of the app in front and puts the clipboard back as it was.
 * The clipboard is cleared first, so "nothing copied" is told apart from
 * "the selection equals what was already on the clipboard".
 */
export const captureSelection = async <S>(
  deps: SelectionDeps<S>
): Promise<SelectionResult> => {
  // Where focus was when Double Shift was pressed, sampled alongside the snapshot.
  const frontAtStart = deps.front().catch(() => null);

  // A clipboard that can't be read can't be put back: it is left alone rather than emptied.
  let saved: S | null;

  try {
    saved = await readSnapshot(
      deps,
      deps.now() + SNAPSHOT_WAIT_MS,
      SNAPSHOT_RETRY_MS
    );
  } catch (error) {
    const refused = error instanceof Error ? refusal(error) : null;

    if (refused !== null) {
      return {
        kind: refused,
        restored: true,
        unchecked: false,
        which: "original",
      };
    }

    throw error;
  }

  if (saved === null) {
    return { kind: "busy", restored: true, unchecked: false };
  }

  const blocked = await beforeCopy(deps, saved, frontAtStart);

  if (blocked !== null) {
    return blocked;
  }

  deps.clear();
  deps.copy();

  const copiedAt = deps.now();
  const until = copiedAt + RESTORE_DEADLINE_MS;

  let polled: { readonly held: boolean; readonly copied: CopiedSelection };

  try {
    polled = await pollText(deps, copiedAt + POLL_MS * POLL_LIMIT, until);
  } catch (error) {
    const refused = error instanceof Error ? refusal(error) : null;

    if (refused === null) {
      throw error;
    }

    // The clipboard couldn't be checked: what is on it now may be a newer copy another app made, which a
    // write would erase. It is left as it is, and the original is reported as not put back.
    if (refused === "unverified") {
      return {
        kind: "unverified",
        restored: false,
        unchecked: false,
        which: "selection",
      };
    }

    // The clipboard was cleared for the copy and now holds a private selection: it goes back to what
    // it held, as one write, without waiting out a hold. One look says whether it took: a failed write,
    // or a clipboard still private or unreadable, may still hold the private selection.
    const restored = await putBackOnce(deps, saved);

    return {
      kind: "concealed",
      restored,
      unchecked: false,
      which: "selection",
    };
  }

  const {
    copied: { files, html, source, text },
    held,
  } = polled;

  // Without a readable selection, a later snapshot could be a newer copy: never put back over it.
  if (held) {
    return { kind: "busy", ...NOT_TRIED };
  }

  let ended: PutBackResult;

  try {
    ended = await restoreAfter(deps, saved, { files, html, text }, until);
  } catch (error) {
    const refused = error instanceof Error ? refusal(error) : null;

    if (refused === null) {
      throw error;
    }

    // A password manager wrote a private item meanwhile: it is the user's newer copy, so the restore
    // stops and leaves it. Or the clipboard can't be checked any more, so a newer copy can't be told
    // apart: the restore stops without writing. The capture is kept either way: it came from a read the
    // change counter vouched for, made before either.
    ended =
      refused === "concealed"
        ? { restored: true, unchecked: false }
        : { restored: false, unchecked: false };
  }

  // Finder copies a file's name as text beside it: the file is what was selected. Other text beside a file URL is the selection.
  if (files.length > 0 && namesTheFiles(text, files)) {
    return { kind: "files", paths: files, ...ended };
  }

  if (text.trim() === "") {
    return { kind: "none", ...ended };
  }

  // Windows copies lines with CRLF; the shelf keeps the LF a text field would leave.
  return {
    html: html.trim() === "" ? null : html,
    kind: "text",
    source: source.trim() === "" ? null : source.trim(),
    text: text.replaceAll("\r\n", "\n"),
    ...ended,
  };
};
