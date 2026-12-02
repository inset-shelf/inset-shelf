import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

// oxlint-disable-next-line strict-void-return -- node types execFile's callback overloads for promisify only loosely.
const execFileAsync = promisify(execFile);

/** Longer than the kernel takes to list its volumes: `mount` with no argument asks none of them. */
const TIMEOUT_MS = 1500;

/** The Mac's mounted volumes, one a line: "<what> on <where> (<type>, <flags>)". Read from the kernel's list, so no volume is asked, and none wakes. */
export const mountTable = async (): Promise<string> => {
  const { stdout } = await execFileAsync("/sbin/mount", [], {
    timeout: TIMEOUT_MS,
  });

  return stdout;
};

/** Where a volume is mounted, and whether the system calls it local: its own disks, sticks and disk images are, a share or an automounted folder is not. */
interface Mount {
  readonly root: string;
  readonly local: boolean;
}

const LINE = /^.* \((?<flags>[^()]*)\)$/u;

/** The data volume, whose folders the system also shows at the top of the disk. */
const DATA_VOLUME = "/system/volumes/data";

/** A path as a Mac's disk compares names, with no "..", no trailing slash, and its data-volume spelling dropped. */
const spelled = (at: string): string => {
  const folded = path.posix
    .normalize(at)
    .normalize("NFC")
    .toLowerCase()
    .replace(/\/+$/u, "");

  return folded === DATA_VOLUME || folded.startsWith(`${DATA_VOLUME}/`)
    ? folded.slice(DATA_VOLUME.length)
    : folded;
};

/** The mounts one line names. Where a name holds " on /" itself, each place the line could mean. */
const mountsOf = (line: string): readonly Mount[] => {
  const flags = LINE.exec(line)?.groups?.flags;

  if (flags === undefined) {
    return [];
  }

  const local = flags.split(", ").includes("local");
  const named = line.slice(0, line.lastIndexOf(" ("));

  return [...named.matchAll(/ on (?=\/)/gu)].map((found) => ({
    local,
    root: spelled(named.slice(found.index + found[0].length)),
  }));
};

/**
 * Whether `file` is on a volume the Mac does not call local: a share from
 * Finder's Connect to Server, an NFS export, a folder the automounter
 * fills. Told from the table of mounts alone, by the longest mount that
 * holds the path, so the file and its volume are never asked. A link that
 * leads onto a share is not seen. A table that can't be read, or names no
 * volume for the file, counts as the network: only a file known to be on
 * this computer is taken for one.
 */
export const onNetworkMount = async (
  file: string,
  read: () => Promise<string> = mountTable
): Promise<boolean> => {
  const at = spelled(file);

  try {
    const table = await read();

    const holding = table
      .split("\n")
      .flatMap(mountsOf)
      .filter(({ root }) => at === root || at.startsWith(`${root}/`));

    const longest = Math.max(...holding.map(({ root }) => root.length));

    return (
      holding.length === 0 ||
      holding.some(({ local, root }) => root.length === longest && !local)
    );
  } catch {
    return true;
  }
};
