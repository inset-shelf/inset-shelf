import { describe, expect, it } from "vite-plus/test";

import {
  reportUpdateDownloaded,
  UPDATE_COUNT_URL,
  updateCountBody,
} from "./update-count";

describe(updateCountBody, () => {
  it("names the versions, the channel of the new one, the OS and the architecture", () => {
    expect(updateCountBody("0.7.0", "0.7.1", "darwin", "arm64")).toStrictEqual({
      arch: "arm64",
      channel: "stable",
      from: "0.7.0",
      os: "mac",
      to: "0.7.1",
    });
    expect(
      updateCountBody("0.7.1", "0.7.2-nightly.20261216.3", "win32", "x64")
    ).toStrictEqual({
      arch: "x64",
      channel: "nightly",
      from: "0.7.1",
      os: "win",
      to: "0.7.2-nightly.20261216.3",
    });
  });

  it("counts nothing on a platform the app doesn't ship for", () => {
    expect(updateCountBody("0.7.0", "0.7.1", "linux", "x64")).toBeNull();
    expect(updateCountBody("0.7.0", "0.7.1", "win32", "ia32")).toBeNull();
  });
});

describe(reportUpdateDownloaded, () => {
  const body = updateCountBody("0.7.0", "0.7.1", "darwin", "arm64");

  it("posts the body as JSON, with no cookies or identifiers", async () => {
    const seen: { url: string; init: RequestInit | undefined }[] = [];

    await reportUpdateDownloaded(body, async (url, init) => {
      seen.push({
        init,
        url: new Request(url).url,
      });

      return await Promise.resolve(new Response(null));
    });

    expect(seen).toHaveLength(1);
    expect(seen[0]?.url).toBe(UPDATE_COUNT_URL);
    expect(seen[0]?.init?.method).toBe("POST");
    expect(seen[0]?.init?.headers).toStrictEqual({
      "Content-Type": "application/json",
    });
    expect(seen[0]?.init?.body).toBe(JSON.stringify(body));
  });

  it("swallows a network failure", async () => {
    await expect(
      reportUpdateDownloaded(
        body,
        async () => await Promise.reject(new Error("offline"))
      )
    ).resolves.toBeUndefined();
  });

  it("sends nothing without a body", async () => {
    let calls = 0;

    await reportUpdateDownloaded(null, async () => {
      calls += 1;

      return await Promise.resolve(new Response(null));
    });

    expect(calls).toBe(0);
  });
});
