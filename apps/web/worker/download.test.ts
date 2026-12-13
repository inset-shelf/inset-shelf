import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { handleDownload, latestTagFromGitHub } from "./download";

const RELEASES = "https://github.com/inset-shelf/inset-shelf/releases";

const get = async (
  path: string,
  tag: string | null = "v0.5.1",
  method = "GET"
) =>
  await handleDownload(
    new Request(`https://inset-shelf.com${path}`, { method }),
    {
      latestTag: async () => await Promise.resolve(tag),
    }
  );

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
