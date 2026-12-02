import { describe, expect, it } from "vite-plus/test";

import { onNetworkMount } from "./network-mounts";

/** A Mac's mounted volumes as `mount` prints them: its own disks, a share from Finder's Connect to Server, a USB stick, an NFS export in the home folder, and a disk image opened from the share. */
const TABLE = [
  "/dev/disk3s3s1 on / (apfs, sealed, local, read-only, journaled)",
  "devfs on /dev (devfs, local, nobrowse)",
  "/dev/disk3s1 on /System/Volumes/Data (apfs, local, journaled, nobrowse, protect, root data)",
  "map auto_home on /System/Volumes/Data/home (autofs, automounted, nobrowse)",
  "//anna@nas._smb._tcp.local/Team on /Volumes/Team (smbfs, nodev, nosuid, mounted by anna)",
  "/dev/disk4s1 on /Volumes/USB Stick (exfat, local, nodev, nosuid, noowners)",
  "nas:/export/proj on /Users/anna/nfs (nfs, nodev, nosuid, mounted by anna)",
  "/dev/disk5s1 on /Volumes/Team/image (hfs, local, nodev, nosuid, read-only, noowners, mounted by anna)",
  "//anna@nas/Plans on /old on /Volumes/Plans on /old (2026) (smbfs, nodev, nosuid, mounted by anna)",
  "",
].join("\n");

const read = async (): Promise<string> => await Promise.resolve(TABLE);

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
  ])("finds %s on this computer", async (_, file) => {
    await expect(onNetworkMount(file, read)).resolves.toBeFalsy();
  });

  it.each([
    [
      "can't be read",
      async (): Promise<string> =>
        await Promise.reject(new Error("mount timed out")),
    ],
    ["names no volume", async (): Promise<string> => await Promise.resolve("")],
  ])(
    "takes no file for one on this computer when the table %s",
    async (_, broken) => {
      await expect(
        onNetworkMount("/Users/anna/My Code/proj/a.ts", broken)
      ).resolves.toBeTruthy();
    }
  );

  it("asks only for the table, never about the file", async () => {
    const asked: string[] = [];

    await onNetworkMount("/Volumes/Team/proj/a.ts", async () => {
      asked.push("table");

      return await Promise.resolve(TABLE);
    });

    expect(asked).toStrictEqual(["table"]);
  });
});
