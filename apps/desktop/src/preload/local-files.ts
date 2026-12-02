import { isLocalAbsolutePath } from "@shared/local-path";

/** How many dropped or pasted files one hand-over looks at. */
const FILES_MAX = 50;

/**
 * Hands dropped or pasted files to main by path, keeping three kinds apart.
 * A file on this computer is sent. One whose path isn't on this computer (a
 * network share) is never sent and comes back by name in `refused`, so the
 * page can say so and leaves its bytes unread. One with no path at all (an
 * image copied from a page) is neither.
 *
 * Null only when no file has a path, so the page may read those as bytes.
 * `unsent` is the answer when every path was refused and main was not asked.
 */
export const sendLocal = async <
  Dropped extends { readonly name: string },
  Answer,
>({
  files,
  pathOf,
  send,
  unsent,
}: {
  readonly files: readonly Dropped[];
  /** The file's path on disk, or "" when it has none. */
  readonly pathOf: (file: Dropped) => string;
  readonly send: (paths: readonly string[]) => Promise<Answer>;
  readonly unsent: Answer;
}): Promise<(Answer & { readonly refused: readonly string[] }) | null> => {
  const local: string[] = [];
  const refused: string[] = [];

  for (const file of files.slice(0, FILES_MAX)) {
    const found = pathOf(file);

    if (isLocalAbsolutePath(found)) {
      local.push(found);
    } else if (found !== "") {
      refused.push(file.name);
    }
  }

  if (local.length === 0) {
    return refused.length === 0 ? null : { ...unsent, refused };
  }

  return { ...(await send(local)), refused };
};
