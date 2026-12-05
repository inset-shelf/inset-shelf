import { describe, expect, it } from "vite-plus/test";

import { opensCard, opensDetails } from "./card-click";

describe(opensCard, () => {
  it("opens a closed card on a click on its empty space", () => {
    expect(
      opensCard({ closed: true, onControl: false, selecting: false })
    ).toBeTruthy();
  });

  it("leaves a click on one of a closed card's controls to that control", () => {
    expect(
      opensCard({ closed: true, onControl: true, selecting: false })
    ).toBeFalsy();
  });

  it("does nothing on an open card's empty space", () => {
    expect(
      opensCard({ closed: false, onControl: false, selecting: false })
    ).toBeFalsy();
  });

  it("opens nothing when the click ends a drag that selected the card's words", () => {
    expect(
      opensCard({ closed: true, onControl: false, selecting: true })
    ).toBeFalsy();
  });
});

describe(opensDetails, () => {
  it("opens details on a double-click on an open card's words or empty space", () => {
    expect(
      opensDetails({ closed: false, onControl: false, selecting: true })
    ).toBeTruthy();
  });

  it("leaves a double-click on a link, checkbox, picture or tile to that control", () => {
    expect(
      opensDetails({ closed: false, onControl: true, selecting: false })
    ).toBeFalsy();
  });

  it("leaves a closed card's double-click to the wait its first click started", () => {
    expect(
      opensDetails({ closed: true, onControl: false, selecting: false })
    ).toBeFalsy();
  });
});
