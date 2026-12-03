import { describe, expect, it } from "vite-plus/test";

import { mountTable, onNetworkMount } from "./network-mounts";

/** A Mac's mounted volumes: its own disks, a folder the automounter fills, a share from Finder's Connect to Server, a USB stick, an NFS export in the home folder, a disk image opened from the share, and a share whose name reads like a line `mount` prints. */
const VOLUMES = [
  { local: true, root: "/" },
  { local: true, root: "/dev" },
  { local: true, root: "/System/Volumes/Data" },
  { local: false, root: "/System/Volumes/Data/home" },
  { local: false, root: "/Volumes/Team" },
  { local: true, root: "/Volumes/USB Stick" },
  { local: false, root: "/Users/anna/nfs" },
  { local: true, root: "/Volumes/Team/image" },
  { local: false, root: "/Volumes/Plans on /old (2026)" },
];

const RECORD_BYTES = 2168;
const NOSUID_AND_NODEV = 0x18;
const LOCAL = 0x10_00;

/** The volumes as the kernel keeps them, in base64: one `struct statfs` each (<sys/mount.h>), its flags at byte 64, its type at 72, its mount point at 88 and what is mounted at 1112. */
const kept = (volumes: typeof VOLUMES): string =>
  Buffer.concat(
    volumes.map(({ local, root }) => {
      const record = Buffer.alloc(RECORD_BYTES);

      record.writeUInt32LE(
        local ? NOSUID_AND_NODEV + LOCAL : NOSUID_AND_NODEV,
        64
      );
      record.write(local ? "apfs" : "smbfs", 72);
      record.write(root, 88);
      record.write(local ? "/dev/disk3s1" : "//anna@nas/share", 1112);

      return record;
    })
  ).toString("base64");

/** A Mac that answers with its kernel's kept table and nothing else: no volume is there to ask. */
const read = async (): Promise<Awaited<ReturnType<typeof mountTable>>> =>
  await mountTable(async () => await Promise.resolve(kept(VOLUMES)));

describe(mountTable, () => {
  it("reads where each volume is mounted and whether it is local from the table the kernel keeps", async () => {
    await expect(read()).resolves.toStrictEqual(VOLUMES);
  });

  it.runIf(process.platform === "darwin")(
    "finds the system's own disk on this computer, from this Mac's kernel",
    async () => {
      await expect(onNetworkMount("/usr/bin/osascript")).resolves.toBeFalsy();
    }
  );
});

describe(onNetworkMount, () => {
  it.each([
    ["a share mounted from Finder", "/Volumes/Team/proj/a.ts"],
    ["the share's own folder", "/Volumes/Team"],
    ["an NFS export mounted in the home folder", "/Users/anna/nfs/proj/a.ts"],
    ["a share spelled with other capitals", "/volumes/TEAM/proj/a.ts"],
    ["a share reached through ..", "/Users/anna/../../Volumes/Team/a.ts"],
    [
      "a share reached through the data volume",
      "/System/Volumes/Data/Volumes/Team/a.ts",
    ],
    ["a folder the automounter fills from the network", "/home/anna/proj/a.ts"],
    [
      "a share whose name holds ' on /' and brackets",
      "/Volumes/Plans on /old (2026)/a.ts",
    ],
  ])("finds %s on the network", async (_, file) => {
    await expect(onNetworkMount(file, read)).resolves.toBeTruthy();
  });

  it.each([
    ["a file in the home folder", "/Users/anna/My Code/proj/a.ts"],
    ["a file on a USB stick", "/Volumes/USB Stick/proj/a.ts"],
    ["a file on a disk image opened from a share", "/Volumes/Team/image/a.ts"],
    [
      "a folder whose name only starts like a share's",
      "/Volumes/Teamwork/a.ts",
    ],
    [
      "a file reached through the data volume",
      "/System/Volumes/Data/Users/anna/a.ts",
    ],
    ["a folder named like the end of a share's name", "/old (2026)/a.ts"],
  ])("finds %s on this computer, while shares are mounted", async (_, file) => {
    await expect(onNetworkMount(file, read)).resolves.toBeFalsy();
  });

  it.each([
    [
      "can't be read",
      async (): Promise<never> =>
        await Promise.reject(new Error("the read timed out")),
    ],
    ["names no volume", async (): Promise<[]> => await Promise.resolve([])],
    [
      "is not answered",
      async () => await mountTable(async () => await Promise.resolve(null)),
    ],
    [
      "is cut short",
      async () =>
        await mountTable(
          async () =>
            await Promise.resolve(
              Buffer.from(kept(VOLUMES), "base64")
                .subarray(0, RECORD_BYTES + 100)
                .toString("base64")
            )
        ),
    ],
    [
      "is of another shape",
      async () =>
        await mountTable(
          async () =>
            await Promise.resolve(
              Buffer.concat([
                Buffer.alloc(8),
                Buffer.from(kept(VOLUMES), "base64").subarray(0, -8),
              ]).toString("base64")
            )
        ),
    ],
  ])(
    "takes no file for one on this computer when the table %s",
    async (_, broken) => {
      await expect(
        onNetworkMount("/Users/anna/My Code/proj/a.ts", broken)
      ).resolves.toBeTruthy();
    }
  );

  it("asks only for the table, never about the file", async () => {
    const asked: (readonly string[])[] = [];

    await onNetworkMount(
      "/Volumes/Team/proj/a.ts",
      async () =>
        await mountTable(async (_, args) => {
          asked.push(args);

          return await Promise.resolve(kept(VOLUMES));
        })
    );

    expect(asked).toStrictEqual([[]]);
  });
});
