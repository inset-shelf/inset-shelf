import { describe, expect, it } from "vite-plus/test";

import { PATH_MAX } from "./code-place";
import {
  OriginSchema,
  originFolder,
  originName,
  shownFolder,
  showFileAction,
} from "./file-origin";

describe("a file's stored origin", () => {
  it.each([
    ["a Mac path", "/Users/someone/Projects/a.pdf"],
    ["a Windows path", "C:\\Users\\someone\\Documents\\a.pdf"],
    ["a Windows path with a small drive letter", "d:\\Work\\a.pdf"],
    ["a network share", "\\\\server\\share\\a.pdf"],
    ["a file named with a backslash on a Mac", "/Users/someone/a\\b.pdf"],
  ])("keeps %s", (_, origin) => {
    expect(OriginSchema.safeParse(origin).data).toBe(origin);
  });

  it.each([
    ["a relative path", "Projects/a.pdf"],
    ["a drive with no folder after it", "C:a.pdf"],
    ["a step back", "/Users/someone/../other/a.pdf"],
    ["a Windows step back", "C:\\Users\\someone\\..\\other\\a.pdf"],
    ["a NUL", "/Users/someone/a\0.pdf"],
    ["half a character pair", "/Users/someone/a\uD83D.pdf"],
    ["an empty path", ""],
    ["a path longer than the shelf keeps", `/${"a".repeat(PATH_MAX)}`],
  ])("refuses %s", (_, origin) => {
    expect(OriginSchema.safeParse(origin).success).toBeFalsy();
  });
});

describe(originFolder, () => {
  it.each([
    ["/Users/someone/Projects/a.pdf", "/Users/someone/Projects"],
    ["/a.pdf", "/"],
    ["/Users/someone/a\\b.pdf", "/Users/someone"],
    ["C:\\Users\\someone\\Documents\\a.pdf", "C:\\Users\\someone\\Documents"],
    ["C:\\a.pdf", "C:\\"],
    ["C:/Users/someone/a.pdf", "C:/Users/someone"],
    ["\\\\server\\share\\Specs\\a.pdf", "\\\\server\\share\\Specs"],
  ])("finds the folder of %s", (origin, folder) => {
    expect(originFolder(origin)).toBe(folder);
  });
});

describe(originName, () => {
  it.each([
    ["/Users/someone/Projects/a.pdf", "a.pdf"],
    ["/Users/someone/a\\b.pdf", "a\\b.pdf"],
    ["C:\\Users\\someone\\Documents\\a.pdf", "a.pdf"],
  ])("finds the name of %s", (origin, name) => {
    expect(originName(origin)).toBe(name);
  });
});

describe(shownFolder, () => {
  it.each([
    ["/Users/someone/Projects/a.pdf", "/Users/someone", "~/Projects"],
    ["/Users/someone/a.pdf", "/Users/someone", "~"],
    ["/Users/someone/Projects/a.pdf", "/Users/someone/", "~/Projects"],
    [
      "C:\\Users\\someone\\Documents\\a.pdf",
      "C:\\Users\\someone",
      "~\\Documents",
    ],
    [
      "c:\\users\\Someone\\Documents\\a.pdf",
      "C:\\Users\\someone",
      "~\\Documents",
    ],
    ["C:\\Users\\someone\\a.pdf", "C:\\Users\\someone", "~"],
  ])("writes the home folder of %s as ~", (origin, home, shown) => {
    expect(shownFolder(origin, home)).toBe(shown);
  });

  it.each([
    [
      "/Users/someone2/Projects/a.pdf",
      "/Users/someone",
      "/Users/someone2/Projects",
    ],
    [
      "C:\\Users\\someone2\\Documents\\a.pdf",
      "C:\\Users\\someone",
      "C:\\Users\\someone2\\Documents",
    ],
    ["/Volumes/Work/Specs/a.pdf", "/Users/someone", "/Volumes/Work/Specs"],
    ["D:\\Projects\\a.pdf", "C:\\Users\\someone", "D:\\Projects"],
    ["\\\\server\\share\\a.pdf", "C:\\Users\\someone", "\\\\server\\share"],
    ["/a.pdf", "/Users/someone", "/"],
    ["C:\\a.pdf", "C:\\Users\\someone", "C:\\"],
  ])("writes a folder outside home as it is: %s", (origin, home, shown) => {
    expect(shownFolder(origin, home)).toBe(shown);
  });

  it.each([
    [
      "a decomposed home and a composed path",
      "/Users/ju\u0308rg",
      "/Users/j\u00FCrg/Projects/a.pdf",
    ],
    [
      "a composed home and a decomposed path",
      "/Users/j\u00FCrg",
      "/Users/ju\u0308rg/Projects/a.pdf",
    ],
  ])(
    "writes home as ~ from %s, as a Mac's disk names it either way",
    (_, home, origin) => {
      expect(shownFolder(origin, home)).toBe("~/Projects");
    }
  );

  it("tells capitals apart on a Mac path", () => {
    expect(shownFolder("/users/someone/Projects/a.pdf", "/Users/someone")).toBe(
      "/users/someone/Projects"
    );
  });

  it("writes the folder as it is when home is not known", () => {
    expect(shownFolder("/Users/someone/Projects/a.pdf", null)).toBe(
      "/Users/someone/Projects"
    );
  });
});

describe(showFileAction, () => {
  it("names the app that shows the file", () => {
    expect(showFileAction(true)).toBe("Show in Finder");
    expect(showFileAction(false)).toBe("Show in File Explorer");
  });
});
