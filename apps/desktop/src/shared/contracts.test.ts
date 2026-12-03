import { describe, expect, it } from "vite-plus/test";

import {
  captureContract,
  pickerContract,
  screenshotContract,
} from "./contracts";

const choose = pickerContract.methods.choose.input;
const submitCapture = captureContract.methods.submit.input;
const addScreenshot = screenshotContract.methods.addToShelf.input;

describe("the window picker's choose message", () => {
  it("takes the picked windows' ids, in the order picked", () => {
    expect(choose.parse(["b", "a"])).toStrictEqual(["b", "a"]);
  });

  it("refuses no pick, more windows than an item holds, or an odd id", () => {
    expect(choose.safeParse([]).success).toBeFalsy();
    expect(
      choose.safeParse(Array.from({ length: 21 }, (_, n) => String(n))).success
    ).toBeFalsy();
    expect(choose.safeParse(["x".repeat(101)]).success).toBeFalsy();
  });
});

describe("the capture and screenshot contracts", () => {
  it("validates quick capture submissions with the note's own section", () => {
    const id = "3f1c2b9e-4a7d-4e21-9b0c-5d8e6f7a1b01";

    expect(
      submitCapture.parse({
        keepSelection: true,
        section: { sectionId: id },
        seq: 1,
        text: "Follow up tomorrow",
      })
    ).toStrictEqual({
      keepSelection: true,
      section: { sectionId: id },
      seq: 1,
      text: "Follow up tomorrow",
    });
    expect(
      submitCapture.parse({
        keepSelection: false,
        section: { newSection: "  Office move " },
        seq: 1,
        text: "Boxes",
      }).section
    ).toStrictEqual({ newSection: "Office move" });
    expect(
      submitCapture.safeParse({
        keepSelection: true,
        section: { sectionId: "not-a-uuid" },
        seq: 1,
        text: "",
      }).success
    ).toBeFalsy();
    expect(
      submitCapture.safeParse({
        keepSelection: true,
        section: { newSection: "   " },
        seq: 1,
        text: "",
      }).success
    ).toBeFalsy();
  });

  it("validates screenshot save payloads with optional note and section", () => {
    const id = "3f1c2b9e-4a7d-4e21-9b0c-5d8e6f7a1b01";

    expect(
      addScreenshot.parse({
        note: "Header glitch",
        section: { sectionId: id },
        seq: 3,
      })
    ).toStrictEqual({
      note: "Header glitch",
      section: { sectionId: id },
      seq: 3,
    });
    expect(addScreenshot.parse({ seq: 4 })).toStrictEqual({ seq: 4 });
  });
});
