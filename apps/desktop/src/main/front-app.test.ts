import { describe, expect, it } from "vite-plus/test";

import { parseFrontApp } from "./front-app";

describe(parseFrontApp, () => {
  it("reads the app and its window's title", () => {
    expect(
      parseFrontApp(
        '{"name":"Claude","path":"/Applications/Claude.app","pid":8855,"title":"Claude"}'
      )
    ).toStrictEqual({
      name: "Claude",
      path: "/Applications/Claude.app",
      pid: 8855,
      title: "Claude",
    });
  });

  it("gives null for no app in front or an answer it can't read", () => {
    expect(parseFrontApp("null")).toBeNull();
    expect(parseFrontApp("not json")).toBeNull();
    expect(parseFrontApp('{"name":"Claude"}')).toBeNull();
  });
});
