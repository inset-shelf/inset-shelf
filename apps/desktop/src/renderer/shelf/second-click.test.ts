import { describe, expect, it } from "vite-plus/test";

import { secondClickOpens } from "./second-click";

describe(secondClickOpens, () => {
  it("opens the picture when the next click is the double-click's second, on the row the first one opened", () => {
    expect(secondClickOpens({ count: 2, rowOpen: true })).toBeTruthy();
  });

  it("opens nothing once another row is the open one, though the system still counts the click as a second", () => {
    expect(secondClickOpens({ count: 2, rowOpen: false })).toBeFalsy();
  });

  it("opens nothing on a click the system counts as a first", () => {
    expect(secondClickOpens({ count: 1, rowOpen: true })).toBeFalsy();
  });
});
