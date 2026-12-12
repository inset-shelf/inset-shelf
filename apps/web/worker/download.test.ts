import { describe, expect, it } from "vite-plus/test";

import { handleDownload } from "./download";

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

  it("sends a portable zip to the file of the latest tag", async () => {
    const reply = await get("/download/win-arm64-zip");

    expect(reply?.headers.get("Location")).toBe(
      `${RELEASES}/download/v0.5.1/inset-shelf-0.5.1-win-arm64.zip`
    );
  });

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
