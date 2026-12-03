import path from "node:path";

import { runAutomation } from "./page-address";

/** One volume in the kernel's table is a `struct statfs` (<sys/mount.h>): its flags at byte 64 and where it is mounted at byte 88, as text of up to 1024 bytes that a zero ends. */
const RECORD_BYTES = 2168;
const FLAGS_AT = 64;
const ROOT_AT = 88;
const ROOT_BYTES = 1024;

/** The flag of a volume on this computer's own disks, which `mount` prints as "local". */
const MNT_LOCAL = 0x10_00;

/** Has getfsstat(2) "directly return the information retained in the kernel to avoid delays caused by waiting for updated information from a file system that is perhaps temporarily unable to respond". */
const MNT_NOWAIT = 2;

/**
 * Prints the kernel's table of mounted volumes, in base64. It asks the kernel
 * alone. `mount` reads the same table and then asks each volume whether it
 * is sealed, so one share that has stopped answering holds it up.
 * `getfsstat64` gives these records on Intel and Apple silicon alike. Its
 * manual says it will go, and the plain name gives the same records on
 * Apple silicon.
 */
const SCRIPT = `
ObjC.import("Foundation");
var types = ["int", ["void *", "int", "int"]];
var ask;
try {
  ObjC.bindFunction("getfsstat64", types);
  ask = $.getfsstat64;
} catch (removed) {
  ObjC.bindFunction("getfsstat", types);
  ask = $.getfsstat;
}
// Room for volumes mounted between the count and the read.
var size = (ask(null, 0, ${MNT_NOWAIT}) + 8) * ${RECORD_BYTES};
var kept = $.NSMutableData.dataWithLength(size);
var count = ask(kept.mutableBytes, size, ${MNT_NOWAIT});
if (count < 0) { throw new Error("getfsstat failed"); }
kept.setLength(count * ${RECORD_BYTES});
kept.base64EncodedStringWithOptions(0).js;
`;

/** Where a volume is mounted, and whether the system calls it local: its own disks, sticks and disk images are, a share or an automounted folder is not. */
interface Mount {
  readonly root: string;
  readonly local: boolean;
}

/**
 * The Mac's mounted volumes, from the table its kernel keeps: no volume is
 * asked, so none wakes and none that has stopped answering is waited on.
 * Fails when the table can't be had, or is not laid out as records that
 * each name a place.
 */
export const mountTable = async (
  run: typeof runAutomation = runAutomation
): Promise<readonly Mount[]> => {
  const printed = await run(SCRIPT, []);

  if (printed === null) {
    throw new Error("The kernel's mount table could not be read");
  }

  const kept = Buffer.from(printed, "base64");

  if (kept.length % RECORD_BYTES !== 0) {
    throw new Error("The kernel's mount table is cut short");
  }

  return Array.from({ length: kept.length / RECORD_BYTES }, (_, index) => {
    const record = kept.subarray(
      index * RECORD_BYTES,
      (index + 1) * RECORD_BYTES
    );

    const name = record.subarray(ROOT_AT, ROOT_AT + ROOT_BYTES);
    const root = name.subarray(0, name.indexOf(0)).toString("utf-8");

    if (!root.startsWith("/")) {
      throw new Error("The kernel's mount table has another layout");
    }

    // oxlint-disable-next-line no-bitwise -- one flag among the volume's.
    const local = (record.readUInt32LE(FLAGS_AT) & MNT_LOCAL) !== 0;

    return { local, root };
  });
};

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
  read: () => Promise<readonly Mount[]> = mountTable
): Promise<boolean> => {
  const at = spelled(file);

  try {
    const table = await read();

    const holding = table
      .map(({ local, root }) => ({ local, root: spelled(root) }))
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
