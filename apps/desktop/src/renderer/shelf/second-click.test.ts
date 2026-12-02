import { describe, expect, it } from "vite-plus/test";

import { secondClickOpens } from "./second-click";

describe(secondClickOpens, () => {
  it("opens the picture when the next click is the double-click's second, on the row the first one opened", () => {
    expect(
      secondClickOpens({ count: 2, rowOpen: true, selectionMoved: false })
    ).toBeTruthy();
  });

  it("opens nothing once another row is the open one, though the system still counts the click as a second", () => {
    expect(
      secondClickOpens({ count: 2, rowOpen: false, selectionMoved: true })
    ).toBeFalsy();
  });

  it("opens nothing once the selection has moved off the row and come back, though the system still counts the click as a second", () => {
    expect(
      secondClickOpens({ count: 2, rowOpen: true, selectionMoved: true })
    ).toBeFalsy();
  });

  it("opens nothing when the first click left the row closed", () => {
    expect(
      secondClickOpens({ count: 2, rowOpen: false, selectionMoved: false })
    ).toBeFalsy();
  });

  it("opens nothing on a click the system counts as a first", () => {
    expect(
      secondClickOpens({ count: 1, rowOpen: true, selectionMoved: false })
    ).toBeFalsy();
  });
});
