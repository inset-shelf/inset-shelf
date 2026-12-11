import { describe, expect, it } from "vite-plus/test";

import worker from "./legacy-redirect";

describe("legacy redirect", () => {
  it("sends every old address to the same path and query on inset-shelf.com", () => {
    const reply = worker.fetch(
      new Request(
        "https://inset-shelf.levexis.workers.dev/feedback?v=0.5.0&os=macOS+15.2"
      )
    );

    expect(reply.status).toBe(308);
    expect(reply.headers.get("Location")).toBe(
      "https://inset-shelf.com/feedback?v=0.5.0&os=macOS+15.2"
    );
  });
});
