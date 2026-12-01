/** A draft handed to the shelf goes after what its composer already holds, on its own line. */
export const mergeDraft = (current: string, incoming: string): string =>
  current.trim() === "" ? incoming : `${current.trimEnd()}\n${incoming}`;
