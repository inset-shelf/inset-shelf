import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { handleDownload, latestTagFromGitHub } from "./download";
import type { DownloadCount } from "./download-stats";

const RELEASES = "https://github.com/inset-shelf/inset-shelf/releases";

const recorded: [DownloadCount, string | null][] = [];
const pending: Promise<unknown>[] = [];

const get = async (
  path: string,
  tag: string | null = "v0.5.1",
  method = "GET"
) => {
  const reply = await handleDownload(
    new Request(`https://inset-shelf.com${path}`, { method }),
    {
      latestTag: async () => await Promise.resolve(tag),
      record: async (count, found) => {
        recorded.push([count, found]);
        await Promise.resolve();
      },
      waitUntil: (work) => {
        pending.push(work);
      },
    }
  );

  await Promise.all(pending);

  return reply;
};

describe("download counting", () => {
  it("counts an installer with its OS, arch and the current tag", async () => {
    recorded.length = 0;
    await get("/download/mac-arm64");
    await get("/download/win-x64-zip", "v0.7.1");

    expect(recorded).toStrictEqual([
      [{ arch: "arm64", kind: "installer", os: "mac" }, "v0.5.1"],
      [{ arch: "x64", kind: "zip", os: "win" }, "v0.7.1"],
    ]);
  });

  it("doesn't count checksums, unknown targets or HEAD-less methods", async () => {
    recorded.length = 0;
    await get("/download/checksums");
    await get("/download/linux");
    await get("/download/mac-arm64", "v1", "POST");

    expect(recorded).toStrictEqual([]);
  });
});

describe("HEAD requests", () => {
  it("redirect like GET but are not counted", async () => {
    recorded.length = 0;

    const head = await get("/download/mac-arm64", "v0.7.1", "HEAD");
    const zip = await get("/download/win-x64-zip", "v0.7.1", "HEAD");

    expect(head?.status).toBe(302);
    expect(zip?.status).toBe(302);
    expect(recorded).toStrictEqual([]);
  });
});

describe("download redirect", () => {
  it.each([
    ["mac-arm64", "Inset-Shelf-mac-arm64.dmg"],
    ["mac-x64", "Inset-Shelf-mac-x64.dmg"],
    ["win-x64", "Inset-Shelf-win-x64.exe"],
    ["checksums", "SHA256SUMS.txt"],
  ])("sends /download/%s to the latest %s", async (target, file) => {
    const reply = await get(`/download/${target}`);

    expect(reply?.status).toBe(302);
    expect(reply?.headers.get("Location")).toBe(
      `${RELEASES}/latest/download/${file}`
    );
  });

  it.each(["mac-arm64", "mac-x64", "win-x64", "win-arm64"])(
    "sends the %s zip to the file of the latest tag",
    async (arch) => {
      const reply = await get(`/download/${arch}-zip`);

      expect(reply?.headers.get("Location")).toBe(
        `${RELEASES}/download/v0.5.1/inset-shelf-0.5.1-${arch}.zip`
      );
    }
  );

  it("falls back to the latest release page when the tag is unknown", async () => {
    const reply = await get("/download/win-x64-zip", null);

    expect(reply?.headers.get("Location")).toBe(`${RELEASES}/latest`);
  });

  it("answers 404 for an unknown target and leaves other paths alone", async () => {
    const unknown = await get("/download/linux");

    expect(unknown?.status).toBe(404);
    await expect(get("/docs/install")).resolves.toBeNull();
  });

  it("only answers GET and HEAD", async () => {
    const head = await get("/download/mac-arm64", "v1", "HEAD");
    const post = await get("/download/mac-arm64", "v1", "POST");

    expect(head?.status).toBe(302);
    expect(post?.status).toBe(405);
  });
});

describe("latest tag", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads the tag from the releases/latest redirect", async () => {
    vi.stubGlobal(
      "fetch",
      async () =>
        await Promise.resolve(
          new Response(null, {
            headers: { Location: `${RELEASES}/tag/v0.6.0` },
            status: 302,
          })
        )
    );

    await expect(latestTagFromGitHub()).resolves.toBe("v0.6.0");
  });

  it("gives null when GitHub can't be reached, so zips fall back", async () => {
    vi.stubGlobal("fetch", async () => {
      await Promise.resolve();
      throw new TypeError("network error");
    });

    await expect(latestTagFromGitHub()).resolves.toBeNull();
  });
});
