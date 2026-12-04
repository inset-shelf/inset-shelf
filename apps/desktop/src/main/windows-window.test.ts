import { describe, expect, it } from "vite-plus/test";

import {
  addressBarPage,
  commandLineArgs,
  commandLineDocument,
  isBrowserApp,
  matchingWindow,
} from "./windows-window";

describe(isBrowserApp, () => {
  it("knows browsers by their executable, in any case", () => {
    expect(
      isBrowserApp("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe")
    ).toBeTruthy();
    expect(
      isBrowserApp("C:\\Program Files\\Mozilla Firefox\\FIREFOX.EXE")
    ).toBeTruthy();
    expect(isBrowserApp("C:\\Windows\\notepad.exe")).toBeFalsy();
    expect(isBrowserApp(null)).toBeFalsy();
  });
});

describe(addressBarPage, () => {
  it("reads Chromium's address without its scheme as https", () => {
    expect(addressBarPage("github.com/levinbaenninger/inset-shelf")).toBe(
      "https://github.com/levinbaenninger/inset-shelf"
    );
  });

  it("keeps an address with its scheme", () => {
    expect(addressBarPage("http://localhost:3000/a")).toBe(
      "http://localhost:3000/a"
    );
    expect(addressBarPage("localhost:3000")).toBe("https://localhost:3000/");
  });

  it("drops a search, a bare word and other schemes", () => {
    expect(addressBarPage("how to link windows")).toBeNull();
    expect(addressBarPage("notes")).toBeNull();
    expect(addressBarPage("file:///C:/x.txt")).toBeNull();
    expect(addressBarPage("about:blank")).toBeNull();
    expect(addressBarPage("mailto:anna@example.com")).toBeNull();
  });

  it("drops an empty bar", () => {
    expect(addressBarPage("")).toBeNull();
  });
});

describe(commandLineArgs, () => {
  it("splits on spaces outside quotes", () => {
    expect(
      commandLineArgs(
        '"C:\\Windows\\notepad.exe"  "C:\\Users\\Anna\\My notes.txt" /A'
      )
    ).toStrictEqual([
      "C:\\Windows\\notepad.exe",
      "C:\\Users\\Anna\\My notes.txt",
      "/A",
    ]);
  });
});

const exists = async (): Promise<boolean> => await Promise.resolve(true);

describe(commandLineDocument, () => {
  it("takes the file the title names", async () => {
    await expect(
      commandLineDocument(
        '"C:\\Windows\\notepad.exe" "C:\\Users\\Anna\\plan.txt"',
        "plan.txt - Notepad",
        exists
      )
    ).resolves.toBe("C:\\Users\\Anna\\plan.txt");
  });

  it("ignores a file the title doesn't name, an option and the app itself", async () => {
    await expect(
      commandLineDocument(
        '"C:\\Apps\\editor.exe" --log C:\\Temp\\log.txt',
        "Untitled - Editor",
        exists
      )
    ).resolves.toBeNull();
    await expect(
      commandLineDocument('"C:\\Apps\\editor.exe"', "editor.exe", exists)
    ).resolves.toBeNull();
  });

  it("ignores a network share and a path that is no file", async () => {
    await expect(
      commandLineDocument(
        'app.exe "\\\\server\\share\\plan.txt"',
        "plan.txt",
        exists
      )
    ).resolves.toBeNull();
    await expect(
      commandLineDocument(
        'app.exe "C:\\plan.txt"',
        "plan.txt",
        async () => await Promise.resolve(false)
      )
    ).resolves.toBeNull();
  });
});

describe(matchingWindow, () => {
  const listed = [
    {
      id: 1,
      owner: { name: "Notepad", path: "C:\\Windows\\notepad.exe" },
      title: "a.txt - Notepad",
    },
    {
      id: 2,
      owner: { name: "Notepad", path: "C:\\Windows\\notepad.exe" },
      title: "plan.txt - Notepad",
    },
  ];

  it("finds the same app's window with the same title", () => {
    expect(
      matchingWindow(listed, {
        app: "Notepad",
        appPath: "c:\\windows\\NOTEPAD.EXE",
        title: "plan.txt - Notepad",
      })?.id
    ).toBe(2);
  });

  it("matches by name when the app's file wasn't read", () => {
    expect(
      matchingWindow(listed, {
        app: "Notepad",
        appPath: null,
        title: "a.txt - Notepad",
      })?.id
    ).toBe(1);
  });

  it("finds nothing once the window is closed or retitled", () => {
    expect(
      matchingWindow(listed, {
        app: "Notepad",
        appPath: "C:\\Windows\\notepad.exe",
        title: "old.txt - Notepad",
      })
    ).toBeNull();
    expect(
      matchingWindow(listed, { app: "Notepad", appPath: null, title: null })
    ).toBeNull();
  });
});
