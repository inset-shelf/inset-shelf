import { describe, expect, it } from "vite-plus/test";

import { addedNotice, classifyAddedFile, noticeText } from "./added-file";

describe(classifyAddedFile, () => {
  it("shows pictures as images and keeps other files as files", () => {
    expect(
      classifyAddedFile("/Users/me/Desktop/Screen Shot.PNG")
    ).toStrictEqual({
      extension: "png",
      kind: "image",
      name: "Screen Shot.PNG",
    });
    expect(classifyAddedFile("/tmp/Quarterly report.pdf")).toMatchObject({
      extension: "pdf",
      kind: "file",
    });
  });

  it("never keeps a separator or a dot name as the file's name", () => {
    expect(classifyAddedFile(String.raw`/tmp/a\..\b.txt`).name).toBe(
      "a_.._b.txt"
    );
    expect(classifyAddedFile("/tmp/..").name).toBe("File");
    expect(classifyAddedFile("/").name).toBe("File");
  });

  it("keeps the whole extension of a device name of the longest length, which takes “_” in front: the stem gives up the room", () => {
    expect(classifyAddedFile(`/tmp/con.${"a".repeat(247)}.PNG`)).toStrictEqual({
      extension: "png",
      kind: "image",
      name: `_con.${"a".repeat(246)}.PNG`,
    });
    expect(classifyAddedFile(`/tmp/nul.${"é".repeat(247)}.pdf`).name).toBe(
      `_nul.${"é".repeat(123)}.pdf`
    );
  });

  it("keeps a name of the longest length as it is", () => {
    const longest = `${"a".repeat(251)}.pdf`;

    expect(classifyAddedFile(`/tmp/${longest}`).name).toBe(longest);
  });

  it("stores unusual extensions under a safe one", () => {
    expect(classifyAddedFile("/tmp/notes")).toMatchObject({
      extension: "bin",
      kind: "file",
      name: "notes",
    });
    expect(classifyAddedFile("/tmp/archive.tar.gz;rm")).toMatchObject({
      extension: "bin",
    });
  });
});

describe(addedNotice, () => {
  it("says what was added in a done tone when everything was", () => {
    expect(addedNotice(2, 2, [], "file")).toStrictEqual({
      headline: "Added 2 files",
      reasons: [],
      tone: "done",
    });
  });

  it("names what couldn't be added, in a failed tone", () => {
    const notice = addedNotice(1, 2, ["x is a folder, not a file."], "file");

    expect({ text: noticeText(notice), tone: notice.tone }).toStrictEqual({
      text: "Added 1 of 2. x is a folder, not a file.",
      tone: "failed",
    });
  });

  it("fails when the shelf took nothing, even with no reason given", () => {
    expect(addedNotice(0, 1, [], "picture")).toStrictEqual({
      headline: "Nothing was added.",
      reasons: [],
      tone: "failed",
    });
  });

  it("fails when the shelf took fewer than were tried, even with no reason given", () => {
    expect(addedNotice(1, 2, [], "file")).toStrictEqual({
      headline: "Added 1 of 2.",
      reasons: [],
      tone: "failed",
    });
  });
});
