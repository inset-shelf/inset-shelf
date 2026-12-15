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

/** The clipboard for the length of one capture: the only way to empty it and to put it back. */
export interface ClipboardTurn<S> {
  /** False when the app has copied something since the capture was asked for: that copy is left there, and nothing is emptied. */
  readonly clear: () => boolean;
  /** Whether the app has copied something since the capture was asked for. A read made after it may show that copy, landed or still on its way. */
  readonly superseded: () => boolean;
  /** False when the app has copied something since the capture was asked for: that copy is left there, and nothing is put back. */
  readonly restore: (snapshot: S) => Promise<boolean>;
}

/** S is whatever the clipboard returns as a full copy of its content; it only goes back in. */
export interface SelectionDeps<S> {
  /**
   * Throws ConcealedClipboardError on a private clipboard, ClipboardChangedError when it changed while read,
   * UnverifiedClipboardError when it couldn't be checked for a change.
   */
  readonly snapshot: () => Promise<S>;
  /**
   * Runs the capture as one turn at the clipboard. It starts once every copy
   * of the shelf's asked for before it has landed, so what the capture puts
   * back holds that copy. One asked for during it lands after it, so the
   * capture reads the selection and that copy is what the clipboard keeps.
   */
  readonly turn: <T>(
    capture: (turn: ClipboardTurn<S>) => Promise<T>
  ) => Promise<T>;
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
  /**
   * Whether the clipboard still holds `snapshot`, unchanged since it was read; false when that can't be told.
   * Emptying it counts as a change, also when it was empty: one unchanged after the capture emptied it was
   * never reached.
   */
  readonly unchanged: (snapshot: S) => Promise<boolean>;
  /**
   * Whether the clipboard, read as `current`, holds `saved`'s content again: put back, or still empty for an
   * empty one. It judges that read and makes none of its own, which a hold starting meanwhile would spoil.
   */
  readonly holds: (saved: S, current: S) => Promise<boolean>;
  /** The plain text and HTML in a snapshot, "" for either it hasn't, the files it lists, and whether they were cut (null when the read can't say). */
  readonly content: (snapshot: S) => Promise<{
    readonly cut: boolean | null;
    readonly files: readonly string[];
    readonly html: string;
    readonly text: string;
  }>;
  /** False for a read made while another app had the clipboard open: Electron hands back formats with nothing in them. */
  readonly readable: (snapshot: S) => boolean;
  /** True for an unreadable read that listed the clipboard's own formats with no data in them: no app holds it, and no wait ends that. */
  readonly dataless: (snapshot: S) => boolean;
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

/**
 * How many polls a copy gets before the capture takes it that nothing was selected: about 0.2 s,
 * which apps copy well within, so Quick Capture opens quickly when nothing is.
 */
const POLL_LIMIT = 8;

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
  /** The app copied something itself before the selection was read: that copy keeps the clipboard, and nothing is saved. */
  | (PutBackResult & { readonly kind: "superseded" })
  /** The window in front changed before the copy could be sent, so nothing was copied and the clipboard was left alone. */
  | (PutBackResult & { readonly kind: "moved" })
  /** Another app held the clipboard, so the selection couldn't be copied. Left alone if it held it from the start. */
  | (PutBackResult & { readonly kind: "busy" })
  /** The clipboard listed formats with no data in them and stayed so: with nothing read to put back after a copy, it was left alone and nothing was copied. */
  | (PutBackResult & { readonly kind: "unreadable" })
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

/** A snapshot that could be read, waiting for another app to let go of the clipboard; if none can by `until`, what the last read met. */
const readSnapshot = async <S>(
  deps: SelectionDeps<S>,
  until: number,
  retryMs: number
): Promise<{ readonly saved: S } | { readonly met: "busy" | "unreadable" }> => {
  const snapshot = await deps.snapshot().catch(orNull);

  if (snapshot !== null && deps.readable(snapshot)) {
    return { saved: snapshot };
  }

  if (deps.now() >= until) {
    return {
      met: snapshot !== null && deps.dataless(snapshot) ? "unreadable" : "busy",
    };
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
 * Whether another app held the clipboard over a copy that read as nothing selected. An empty clipboard
 * reads as empty while it is held too, so no read shows the hold. One still as it was saved, with nothing
 * copied, was reached by neither the emptying nor the app's copy: it is held, and holds what it held.
 */
const unreached = async <S>(
  deps: SelectionDeps<S>,
  saved: S,
  copied: CopiedSelection
): Promise<boolean> =>
  !holdsCopy(copied) && (await deps.unchanged(saved).catch(() => false));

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
  /** Another app copied something newer meanwhile: it is left alone. */
  | { readonly kind: "newer" }
  /** The clipboard couldn't be told from a hold until time ran out. */
  | { readonly kind: "held" };

/** What one read shows of the capture: the capture itself, a newer copy, or too little to say. */
type Verdict = "ours" | "newer" | "unsure";

const sameFiles = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((file, at) => file === b[at]);

/** Line breaks and edges as an app may hand text back, to compare it with the text read. */
const words = (text: string): string => text.replaceAll("\r\n", "\n").trim();

/** After a hold, a field holds what the capture copied, or another copy; one that came back empty may be a read cut short. */
const against = (seen: string, had: string): Verdict => {
  if (seen === had) {
    return "ours";
  }

  return seen === "" ? "unsure" : "newer";
};

/**
 * What one read of the clipboard says, judged by itself: a hold turns a read
 * empty or half-read without an error, so a read shows a newer copy only by
 * showing something else, never by lacking something the capture had. After a
 * hold the text and HTML are what was copied, or another one is a newer copy.
 * Files cut are one too: the capture copies; the same files with no effect
 * to read are unsure, since the read may have hidden a cut. Files carry no text or HTML to tell a newer copy by, so the read's own list
 * of files is compared: another list, or text where the capture had none,
 * is a newer copy; no list at all, with nothing else shown, is unsure.
 */
const verdictOn = async <S>(
  deps: SelectionDeps<S>,
  snapshot: S,
  copied: Copied,
  afterHold: boolean
): Promise<Verdict> => {
  const { cut, files, html, text } = await deps.content(snapshot);

  // The capture only copies: files cut since were cut by the user.
  if (cut === true) {
    return "newer";
  }

  if (afterHold) {
    const fields = new Set([
      against(text, copied.text),
      against(html, copied.html),
    ]);

    if (fields.has("newer")) {
      return "newer";
    }

    if (fields.has("unsure")) {
      return "unsure";
    }
  }

  // A text capture copies no files: a list seen after a hold is a newer copy, as Finder copies a file beside its name.
  if (copied.files.length === 0) {
    return afterHold && files.length > 0 ? "newer" : "ours";
  }

  if (files.length > 0) {
    if (!sameFiles(files, copied.files)) {
      return "newer";
    }

    // The list may be the capture's while the read hid a cut of it.
    return cut === null ? "unsure" : "ours";
  }

  return words(text) !== "" && words(text) !== words(copied.text)
    ? "newer"
    : "unsure";
};

/**
 * The clipboard right after the capture, read until one read says what is
 * there: a read under a hold, one that fails, and one too empty to judge are
 * read again after a pause, until time runs out. A read that saw the
 * clipboard change is a newer copy at once, and a private or unverifiable
 * clipboard ends the capture, as every read of it does.
 */
const baseline = async <S>(
  deps: SelectionDeps<S>,
  copied: Copied,
  until: number,
  afterHold = false
): Promise<Baseline<S>> => {
  const read = await deps
    .snapshot()
    .then((snapshot) => ({ snapshot }))
    .catch(newerOrNull);

  if (read === "newer") {
    return { kind: "newer" };
  }

  if (read !== null && deps.readable(read.snapshot)) {
    const { snapshot } = read;

    // A read that can't be listed says nothing either.
    const verdict = await verdictOn(deps, snapshot, copied, afterHold).catch(
      (): Verdict => "unsure"
    );

    if (verdict !== "unsure") {
      return verdict === "ours"
        ? { kind: "read", snapshot }
        : { kind: "newer" };
    }
  }

  if (deps.now() >= until) {
    return { kind: "held" };
  }

  await deps.wait(RESTORE_RETRY_MS);

  return await baseline(deps, copied, until, true);
};

/** What the clipboard holds now: put back, still the capture, something newer, or unreadable until time ran out. */
type Look = "restored" | "unchanged" | "changed" | "held";

const look = async <S>(
  deps: SelectionDeps<S>,
  saved: S,
  copied: S,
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

const SUPERSEDED: SelectionResult = { kind: "superseded", ...ENDED.changed };

/**
 * Puts the clipboard back and checks it took, waiting out another app's
 * hold before each look. It tries again while the clipboard is still as the
 * capture left it, and never replaces a newer copy: one the app made itself
 * may not be on the clipboard yet for a look to show, so the turn says.
 */
const putBack = async <S>(
  deps: SelectionDeps<S>,
  turn: ClipboardTurn<S>,
  saved: S,
  copied: S,
  until: number
): Promise<PutBackResult> => {
  let put = true;

  try {
    put = await turn.restore(saved);
  } catch {
    // A write that failed is one more try; the look says what it left.
  }

  if (!put) {
    return ENDED.changed;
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

  return await putBack(deps, turn, saved, copied, until);
};

/** Puts the clipboard back after the capture: judged from what it holds right after the copy. */
const restoreAfter = async <S>(
  deps: SelectionDeps<S>,
  turn: ClipboardTurn<S>,
  saved: S,
  copied: Copied,
  until: number
): Promise<PutBackResult> => {
  const left = await baseline(deps, copied, until);

  switch (left.kind) {
    case "read": {
      return await putBack(deps, turn, saved, left.snapshot, until);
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
  turn: ClipboardTurn<S>,
  saved: S
): Promise<boolean> => {
  try {
    if (!(await turn.restore(saved))) {
      return false;
    }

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
 * The clipboard as it was before the capture, to put back; or how the
 * capture ends before it copies: a private or unverifiable clipboard, or one
 * another app held throughout or that had no data to read, which is left
 * alone rather than emptied.
 */
const readSaved = async <S>(
  deps: SelectionDeps<S>
): Promise<{ readonly saved: S } | { readonly ended: SelectionResult }> => {
  try {
    const read = await readSnapshot(
      deps,
      deps.now() + SNAPSHOT_WAIT_MS,
      SNAPSHOT_RETRY_MS
    );

    return "saved" in read
      ? read
      : { ended: { kind: read.met, restored: true, unchecked: false } };
  } catch (error) {
    const refused = error instanceof Error ? refusal(error) : null;

    if (refused !== null) {
      return {
        ended: {
          kind: refused,
          restored: true,
          unchecked: false,
          which: "original",
        },
      };
    }

    throw error;
  }
};

const capture = async <S>(
  deps: SelectionDeps<S>,
  turn: ClipboardTurn<S>,
  frontAtStart: Promise<number | null>
): Promise<SelectionResult> => {
  const read = await readSaved(deps);

  if ("ended" in read) {
    return read.ended;
  }

  const { saved } = read;
  const blocked = await beforeCopy(deps, saved, frontAtStart);

  if (blocked !== null) {
    return blocked;
  }

  if (!turn.clear()) {
    return SUPERSEDED;
  }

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
    const restored = await putBackOnce(deps, turn, saved);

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

  // The read may have shown the app's own copy, not the selection in front.
  if (turn.superseded()) {
    return SUPERSEDED;
  }

  // Without a readable selection, a later snapshot could be a newer copy: never put back over it.
  if (held) {
    return { kind: "busy", ...NOT_TRIED };
  }

  if (await unreached(deps, saved, polled.copied)) {
    return { kind: "busy", restored: true, unchecked: false };
  }

  let ended: PutBackResult;

  try {
    ended = await restoreAfter(deps, turn, saved, { files, html, text }, until);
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

/**
 * Copies the selection of the app in front and puts the clipboard back as it was.
 * The clipboard is cleared first, so "nothing copied" is told apart from
 * "the selection equals what was already on the clipboard".
 */
export const captureSelection = async <S>(
  deps: SelectionDeps<S>
): Promise<SelectionResult> => {
  // Where focus was when Double Shift was pressed: asked before the turn, which can wait behind a copy of the shelf's.
  const frontAtStart = deps.front().catch(() => null);

  return await deps.turn(
    async (turn) => await capture(deps, turn, frontAtStart)
  );
};
