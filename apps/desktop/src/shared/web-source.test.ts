import { afterEach, describe, expect, it } from "vite-plus/test";

import {
  openingApp,
  allowDevAppLinks,
  chatGptTitleToFind,
  desktopApp,
  desktopLink,
  isAppLink,
  isPageAddress,
  linksInHtml,
  sourceApp,
  sourceLabel,
  t3Thread,
  webUrl,
} from "./web-source";

describe(linksInHtml, () => {
  it("reads web links in order, once each, with the words they were on", () => {
    const html = `<html><body><p>See <a href="https://github.com/a/b/pull/1" class="x">the <b>PR</b></a>,
      <a href='https://example.com/?a=1&amp;b=2'>docs</a> and
      <a href="https://github.com/a/b/pull/1">again</a>.</p></body></html>`;

    expect(linksInHtml(html)).toStrictEqual([
      { text: "the PR", url: "https://github.com/a/b/pull/1" },
      { text: "docs", url: "https://example.com/?a=1&b=2" },
    ]);
  });

  it("skips relative, mail and script links, and names a bare link by its address", () => {
    const html = `<a href="/relative">no</a><a href="mailto:a@b.c">no</a>
      <a href="javascript:alert(1)">no</a><a href="https://example.com"><img src="x"></a>`;

    expect(linksInHtml(html)).toStrictEqual([
      { text: "https://example.com/", url: "https://example.com/" },
    ]);
  });

  it("finds nothing in plain HTML", () => {
    expect(
      linksInHtml("<html><body>The third Inset prototype</body></html>")
    ).toStrictEqual([]);
  });
});

describe(webUrl, () => {
  it("keeps only absolute http and https addresses", () => {
    expect(webUrl("https://claude.ai/chat/1")).toBe("https://claude.ai/chat/1");
    expect(webUrl("file:///etc/hosts")).toBeNull();
    expect(webUrl("not a url")).toBeNull();
  });
});

describe(isPageAddress, () => {
  it("keeps http and https pages", () => {
    expect(isPageAddress("https://claude.ai/chat/1")).toBeTruthy();
    expect(isPageAddress("http://example.com/a?b=c")).toBeTruthy();
  });

  it("refuses files, scripts, data, shares and other schemes", () => {
    const script = ["java", "script:alert(1)"].join("");

    const accepted = [
      "file:///Users/a%20b/%C3%BC.html",
      "file:///Applications/T3 Code.app/Contents/index.html",
      "file://server/share/page.html",
      "file:////server/share/page.html",
      script,
      "data:text/html,<script>1</script>",
      String.raw`\\server\share\a.html`,
      "app://-/index.html",
      "not a url",
    ].filter((address) => isPageAddress(address));

    expect(accepted).toStrictEqual([]);
  });
});

const page = (url: string | null, title: string | null, app = "Zen") =>
  sourceLabel({ app, title, url });

describe(sourceLabel, () => {
  it("names a GitHub pull request or issue by repository and number", () => {
    expect(
      page(
        "https://github.com/levinbaenninger/inset-shelf/pull/1",
        "feat: Inset Shelf prototype by levinbaenninger · Pull Request #1 · levinbaenninger/inset-shelf"
      )
    ).toStrictEqual({
      label: "GitHub · levinbaenninger/inset-shelf #1",
      service: "github",
    });
    expect(
      page("https://github.com/levinbaenninger/inset-shelf/tree/main", "x")
    ).toMatchObject({ label: "GitHub · levinbaenninger/inset-shelf" });
  });

  it("knows a GitHub pull request by its title when the address is missing", () => {
    expect(
      page(
        null,
        "feat: Inset Shelf prototype by levinbaenninger · Pull Request #1 · levinbaenninger/inset-shelf"
      )
    ).toStrictEqual({
      label: "GitHub · levinbaenninger/inset-shelf #1",
      service: "github",
    });
  });

  it("names chats by their title without the site's suffix", () => {
    expect(
      page("https://chatgpt.com/c/123", "Plakat mit PDF-Daten - ChatGPT")
    ).toStrictEqual({
      label: "ChatGPT · Plakat mit PDF-Daten",
      service: "chatgpt",
    });
    expect(
      page("https://claude.ai/chat/1", "Trip plan - Claude")
    ).toStrictEqual({ label: "Claude · Trip plan", service: "claude" });
    expect(page(null, "Plakat mit PDF-Daten", "ChatGPT")).toStrictEqual({
      label: "ChatGPT · Plakat mit PDF-Daten",
      service: "chatgpt",
    });
  });

  it("names a Claude Code session as Claude, by its title", () => {
    const session =
      "https://claude.ai/epitaxy/session_017xdh7zefPkKkoro33RPR3s";

    expect(
      page(session, "Repository structure comparison - Claude Code")
    ).toStrictEqual({
      label: "Claude · Repository structure comparison",
      service: "claude",
    });
    expect(page(session, "Claude Code")).toStrictEqual({
      label: "Claude",
      service: "claude",
    });
  });

  // Read from this PC's windows (Windows 11, 2026-11-27); finding 8 of the hands-on test.
  it("names a Notepad file by Notepad and the file, without .exe, Notepad's name or its unsaved mark", () => {
    const notepad = { label: "Notepad · explore-notes.txt", service: null };

    expect(
      page(null, "explore-notes.txt - Notepad", "Notepad.exe")
    ).toStrictEqual(notepad);
    expect(
      page(null, "*explore-notes.txt - Notepad", "Notepad.exe")
    ).toStrictEqual(notepad);
    expect(page(null, "explore-notes.txt", "Notepad")).toStrictEqual(notepad);
  });

  it("names an Edge page by its site and title, without Edge's profile or other tabs", () => {
    const edge = { label: "example.com · Example Domain", service: null };

    expect(
      page(
        "https://example.com/",
        "Example Domain - Profile 1 - Microsoft\u200B Edge",
        "Microsoft Edge"
      )
    ).toStrictEqual(edge);
    expect(
      page(
        "https://example.com/",
        "Example Domain and 1 more page - Profile 1 - Microsoft\u200B Edge",
        "Microsoft Edge"
      )
    ).toStrictEqual(edge);
  });

  it("reads a Windows browser's title without the browser's name", () => {
    expect(
      page(
        null,
        "feat: Inset Shelf prototype by levinbaenninger · Pull Request #1 · levinbaenninger/inset-shelf - Google Chrome",
        "Google Chrome"
      )
    ).toStrictEqual({
      label: "GitHub · levinbaenninger/inset-shelf #1",
      service: "github",
    });
    expect(
      page(
        "https://chatgpt.com/c/123",
        "Plakat mit PDF-Daten - ChatGPT — Mozilla Firefox",
        "Firefox"
      )
    ).toStrictEqual({
      label: "ChatGPT · Plakat mit PDF-Daten",
      service: "chatgpt",
    });
    expect(
      page(
        "https://example.com/",
        "Example Domain - Google Chrome",
        "Google Chrome"
      )
    ).toStrictEqual({ label: "example.com · Example Domain", service: null });
  });

  it("names a post on X by its author", () => {
    expect(
      page("https://x.com/example/status/123", 'example on X: "A new note" / X')
    ).toStrictEqual({ label: "X · @example", service: "x" });
  });

  it("knows workspace tools by their sites and desktop apps", () => {
    expect(
      page(
        "https://acme.slack.com/archives/C1",
        "launch (Channel) - Acme - Slack"
      )
    ).toMatchObject({ service: "slack" });
    expect(page("https://www.notion.so/Plan-123", "Plan")).toStrictEqual({
      label: "Notion · Plan",
      service: "notion",
    });
    expect(page(null, "Roadmap – Figma", "Figma")).toMatchObject({
      service: "figma",
    });
  });

  it("names other pages by their site and title", () => {
    expect(
      page("https://www.example.com/docs", "Getting started")
    ).toStrictEqual({ label: "example.com · Getting started", service: null });
    expect(page(null, "Notes", "TextEdit")).toStrictEqual({
      label: "TextEdit · Notes",
      service: null,
    });
  });
});

describe(desktopApp, () => {
  it("names the desktop apps an item can be opened in again, and not browsers", () => {
    expect(desktopApp("ChatGPT")).toBe("ChatGPT");
    expect(desktopApp("Claude")).toBe("Claude");
    expect(desktopApp("Zen")).toBeNull();
    expect(desktopApp(null)).toBeNull();
  });
});

describe(chatGptTitleToFind, () => {
  const chat = {
    app: "ChatGPT",
    appLink: null,
    code: null,
    title: "Plan",
    url: null,
  };

  it("finds a ChatGPT thread by its title on Windows when the item kept no link to it", () => {
    expect(chatGptTitleToFind(chat, false, true)).toBe("Plan");
  });

  it("finds no thread by its title while chat lookups are off, when no thread is looked up", () => {
    expect(chatGptTitleToFind(chat, false, false)).toBeNull();
  });

  it("leaves an item with its own link, a Mac's item and another app's to openingApp", () => {
    expect(
      chatGptTitleToFind(
        {
          ...chat,
          appLink: "codex://threads/3f1c2b9e-4a7d-4e21-9b0c-5d8e6f7a1b07",
        },
        false,
        true
      )
    ).toBeNull();
    expect(chatGptTitleToFind(chat, true, true)).toBeNull();
    expect(
      chatGptTitleToFind({ ...chat, app: "Notepad" }, false, true)
    ).toBeNull();
    expect(
      chatGptTitleToFind({ ...chat, title: null }, false, true)
    ).toBeNull();
    expect(chatGptTitleToFind(null, false, true)).toBeNull();
  });
});

describe(sourceApp, () => {
  const chat = {
    app: "ChatGPT",
    appLink: null,
    code: null,
    title: "Plan",
    url: null,
  };

  const linked = {
    ...chat,
    appLink: "codex://threads/3f1c2b9e-4a7d-4e21-9b0c-5d8e6f7a1b07",
  };

  it("offers ChatGPT on Windows for an item its title alone finds, while chat lookups are on", () => {
    expect(sourceApp(chat, false, true)).toBe("ChatGPT");
  });

  it("offers no app on Windows for an item its title alone would find, while chat lookups are off", () => {
    expect(sourceApp(chat, false, false)).toBeNull();
    expect(
      sourceApp({ ...chat, url: "https://chatgpt.com/c/plan" }, false, false)
    ).toBeNull();
  });

  it("still offers ChatGPT for an item with its own link to its thread, whatever chat lookups are", () => {
    expect(sourceApp(linked, false, false)).toBe("ChatGPT");
    expect(sourceApp(linked, false, true)).toBe("ChatGPT");
  });

  it("offers ChatGPT on a Mac, which brings the app forward by name", () => {
    expect(sourceApp(chat, true, false)).toBe("ChatGPT");
  });

  it("offers Claude on Windows for a Claude Code session, which has a link to open at", () => {
    const session = {
      app: "Claude",
      appLink: null,
      code: null,
      title: "Repository structure comparison - Claude Code",
      url: "https://claude.ai/epitaxy/session_017xdh7zefPkKkoro33RPR3s",
    };

    expect(sourceApp(session, false, false)).toBe("Claude");
    expect(
      sourceApp({ ...session, url: "https://claude.ai/epitaxy" }, false, false)
    ).toBeNull();
  });
});

describe(desktopLink, () => {
  it("opens a Claude chat or project in the Claude app", () => {
    expect(
      desktopLink(
        "Claude",
        "https://claude.ai/chat/23fc82e8-8474-4242-8278-d1302d17fc50"
      )
    ).toBe("claude://claude.ai/chat/23fc82e8-8474-4242-8278-d1302d17fc50");
    expect(desktopLink("Claude", "https://claude.ai/recents")).toBeNull();
  });

  it("opens a Claude Code session in the Claude app, at the Code tab's own address", () => {
    const session = "session_017xdh7zefPkKkoro33RPR3s";
    const link = `claude://claude.ai/epitaxy/${session}`;

    expect(
      [
        `https://claude.ai/epitaxy/${session}`,
        `https://claude.ai/epitaxy/${session}/?tab=diff`,
        `https://claude.ai/code/${session}`,
        `https://claude.ai/code/${session}#end`,
      ].map((url) => desktopLink("Claude", url))
    ).toStrictEqual(Array.from({ length: 4 }, () => link));
    expect(isAppLink(link)).toBeTruthy();
  });

  it("opens a Claude Code project in the Claude app, and its threads in the browser", () => {
    const project = "chan_01HbF1q7uj688TA3MLPeKxSy";
    const thread = "cmsg_01HbF1q7uj688TA3MLPeKxSyLWp4ZJjKxRfBoncY7oxjzr";
    const link = `claude://claude.ai/epitaxy/project/${project}`;

    expect(
      [
        `https://claude.ai/epitaxy/project/${project}`,
        `https://claude.ai/code/project/${project}/`,
      ].map((url) => desktopLink("Claude", url))
    ).toStrictEqual([link, link]);
    expect([link, `${link}?thread=${thread}`].map(isAppLink)).toStrictEqual([
      true,
      false,
    ]);
    expect(
      [
        // The app opens the project but drops the thread, so a thread is no app link.
        `https://claude.ai/epitaxy/project/${project}?thread=${thread}`,
        `https://claude.ai/code/project/${project}?thread=${thread}`,
        `https://claude.ai/epitaxy/project/chan_`,
        `https://evil.example/epitaxy/project/${project}`,
      ].map((url) => desktopLink("Claude", url))
    ).toStrictEqual([null, null, null, null]);
    expect(
      desktopLink("Zen", `https://claude.ai/epitaxy/project/${project}`)
    ).toBeNull();
  });

  it("brings Claude forward for a project, not for one of its threads", () => {
    const projectPage =
      "https://claude.ai/epitaxy/project/chan_01HbF1q7uj688TA3MLPeKxSy";

    // Not brought forward by name on macOS either: the thread opens in the browser.
    expect(
      [`${projectPage}?thread=cmsg_01HbF1q7uj688TA3MLPeKxSy`, projectPage].map(
        (url) =>
          openingApp({ app: "Claude", appLink: null, code: null, url }, true)
      )
    ).toStrictEqual([null, "Claude"]);
  });

  it("makes no link for other Claude Code pages, other hosts or a browser", () => {
    const session = "session_017xdh7zefPkKkoro33RPR3s";

    expect(
      [
        "https://claude.ai/epitaxy",
        "https://claude.ai/code/new",
        "https://claude.ai/code/session_",
        "https://claude.ai/code/session_a-b",
        "https://claude.ai/code/cshk_017xdh7yaLfFKJSHQ2kAADENEnehKo1b2mSx8GTUu6G5P3",
        `https://claude.ai/epitaxy/${session}/extra`,
        `https://evil.example/epitaxy/${session}`,
        `http://claude.ai/epitaxy/${session}`,
      ].map((url) => desktopLink("Claude", url))
    ).toStrictEqual(Array.from({ length: 8 }, () => null));
    expect(desktopLink("Zen", `https://claude.ai/code/${session}`)).toBeNull();
  });

  it("opens a Notion page in the Notion app", () => {
    expect(desktopLink("Notion", "https://www.notion.so/Plan-123?pvs=4")).toBe(
      "notion://www.notion.so/Plan-123?pvs=4"
    );
  });

  it("only returns links the shelf opens again", () => {
    expect(desktopLink("Notion", "https://notion.so/Plan-123?pvs=4+x")).toBe(
      "notion://www.notion.so/Plan-123?pvs=4+x"
    );
    expect(
      [
        "https://www.notion.so/a b",
        "https://www.notion.so/",
        "https://www.notion.so/..%2f@evil",
        String.raw`https://www.notion.so/a\b`,
        "https://www.notion.so/a?x=<script>",
      ].map((url) => desktopLink("Notion", url))
    ).toStrictEqual([null, null, null, null, null]);
    expect(
      ["https://www.notion.so/Plan-123", "https://notion.so/a/b?x=1#h"].every(
        (url) => {
          const link = desktopLink("Notion", url);

          return link !== null && isAppLink(link);
        }
      )
    ).toBeTruthy();
  });

  it("leaves pages from a browser, or without an address, to the browser", () => {
    expect(
      desktopLink(
        "Zen",
        "https://claude.ai/chat/23fc82e8-8474-4242-8278-d1302d17fc50"
      )
    ).toBeNull();
    expect(desktopLink("Claude", null)).toBeNull();
  });
});

describe(t3Thread, () => {
  it("turns the address a T3 Code window shows into a link to its thread", () => {
    expect(
      t3Thread(
        "t3code://app/#/f16b4dfa-2599-4042-bd15-192bfa68de3d/456a9b1f-6468-4248-924b-95d637df7ff6"
      )
    ).toStrictEqual({
      link: "t3code://threads/f16b4dfa-2599-4042-bd15-192bfa68de3d/456a9b1f-6468-4248-924b-95d637df7ff6",
      thread: "456a9b1f-6468-4248-924b-95d637df7ff6",
    });
    expect(t3Thread("t3code://app/#/")).toBeNull();
  });
});

describe(isAppLink, () => {
  const uuid = "01a0a981-8186-7a92-af7d-c414d6adda1a";

  afterEach(() => {
    allowDevAppLinks(false);
  });

  it("allows only the exact shapes the shelf makes", () => {
    const refused = [
      `codex://threads/${uuid}`,
      `claude://claude.ai/chat/${uuid}`,
      `claude://claude.ai/project/${uuid}`,
      "claude://claude.ai/epitaxy/session_017xdh7zefPkKkoro33RPR3s",
      `t3code://threads/local-env/${uuid}`,
      "notion://www.notion.so/Plan-0123abcd?pvs=4#section",
    ].filter((link) => !isAppLink(link));

    expect(refused).toStrictEqual([]);
  });

  it("refuses other paths, hosts, schemes and odd characters", () => {
    const accepted = [
      "t3code://threads/a/b",
      `codex://settings/${uuid}`,
      `codex://threads/${uuid}/extra`,
      `claude://evil.example/chat/${uuid}`,
      `claude://claude.ai/chat/${uuid}?x=1`,
      "claude://claude.ai/code/session_017xdh7zefPkKkoro33RPR3s",
      "claude://claude.ai/epitaxy/session_abc?x=1",
      "claude://claude.ai/epitaxy/new",
      "notion://www.notion.so/a b",
      String.raw`notion://www.notion.so/a\b`,
      "notion://evil.example/page",
      "file:///etc/passwd",
      "https://example.com",
    ].filter((link) => isAppLink(link));

    expect(accepted).toStrictEqual([]);
  });

  it("accepts t3code-dev only when development links are allowed", () => {
    const link = `t3code-dev://threads/local-env/${uuid}`;

    expect(isAppLink(link)).toBeFalsy();
    allowDevAppLinks(true);
    expect(isAppLink(link)).toBeTruthy();
    expect(isAppLink("t3code-dev://threads/a/b")).toBeFalsy();
  });
});

describe("labels for desktop apps", () => {
  it("leaves out a title that only names the app", () => {
    expect(
      sourceLabel({ app: "Claude", title: "Claude", url: null })
    ).toStrictEqual({
      label: "Claude",
      service: "claude",
    });
    expect(
      sourceLabel({
        app: "T3 Code (Nightly)",
        title: "T3 Code (Nightly)",
        url: null,
      })
    ).toStrictEqual({ label: "T3 Code", service: "t3code" });
  });

  it("names a T3 Code thread and a Claude chat by their titles", () => {
    expect(
      sourceLabel({
        app: "T3 Code (Nightly)",
        title: "Run Project Locally for Testing",
        url: null,
      })
    ).toStrictEqual({
      label: "T3 Code · Run Project Locally for Testing",
      service: "t3code",
    });
    expect(
      sourceLabel({
        app: "Claude",
        title: "Computing signals from DOM queries - Claude",
        url: "https://claude.ai/chat/23fc82e8-8474-4242-8278-d1302d17fc50",
      })
    ).toStrictEqual({
      label: "Claude · Computing signals from DOM queries",
      service: "claude",
    });
  });
});

describe("labels for code editors", () => {
  const file =
    "/Users/anna/Developer/inset-shelf/apps/desktop/src/shared/recall.ts";

  const root = "/Users/anna/Developer/inset-shelf";
  const title = "recall.ts — inset-shelf";

  it("names the file at its line and the project, with a code mark and the path from home", () => {
    expect(
      sourceLabel(
        { app: "Code", code: { file, line: 147, root }, title, url: null },
        "/Users/anna"
      )
    ).toStrictEqual({
      code: {
        path: "~/Developer/inset-shelf/apps/desktop/src/shared/recall.ts",
      },
      label: "recall.ts:147 · inset-shelf",
      service: null,
    });
  });

  it("names the file alone when no line is stored", () => {
    expect(
      sourceLabel(
        { app: "Code", code: { file, line: null, root }, title, url: null },
        "/Users/anna"
      ).label
    ).toBe("recall.ts · inset-shelf");
  });

  it("names the project as the title does when the file is in no folder of that name", () => {
    expect(
      sourceLabel(
        {
          app: "Code",
          code: { file, line: null, root: null },
          title: "recall.ts — inset (Workspace)",
          url: null,
        },
        "/Users/anna"
      ).label
    ).toBe("recall.ts · inset (Workspace)");
  });

  it("never shows the whole path when the home folder is not known", () => {
    const label = sourceLabel({
      app: "Code",
      code: { file, line: 147, root },
      title,
      url: null,
    });

    expect(label.code?.path).toBe("apps/desktop/src/shared/recall.ts");
    expect(JSON.stringify(label)).not.toContain("/Users/anna");
  });

  it.each([
    ["Code", "● recall.ts — inset-shelf"],
    ["Cursor", "recall.ts — inset-shelf"],
    // Windows: no code place is read there, the title is all there is.
    ["Visual Studio Code", "recall.ts - inset-shelf - Visual Studio Code"],
  ])(
    "tidies the title of %s without a code place into the file and the project",
    (app, raw) => {
      expect(
        sourceLabel({ app, code: null, title: raw, url: null })
      ).toStrictEqual({
        code: { path: null },
        label: "recall.ts · inset-shelf",
        service: null,
      });
    }
  );

  it.each([
    // A dash with spaces is legal in a file's name, and Windows splits on the same dash.
    [
      "Visual Studio Code",
      "Design - notes.md - inset-shelf - Visual Studio Code",
      "Visual Studio Code · Design - notes.md - inset-shelf",
    ],
    // A profile after the project: three parts, and the title alone can't say which two count.
    ["Cursor", "a.ts — proj — Work", "Cursor · a.ts — proj — Work"],
  ])(
    "keeps the whole title of %s when it holds more parts than a file and a project",
    (app, raw, label) => {
      expect(
        sourceLabel({ app, code: null, title: raw, url: null })
      ).toStrictEqual({ label, service: null });
    }
  );

  it("takes no project from a title with more parts, for a file whose folder the title doesn't name", () => {
    expect(
      sourceLabel({
        app: "Code",
        code: { file: "/work/x/Design - notes.md", line: null, root: null },
        title: "Design - notes.md — a — b",
        url: null,
      }).label
    ).toBe("Design - notes.md");
  });

  it("keeps the app and the title when the title names no file and project", () => {
    expect(
      sourceLabel({ app: "Code", title: "Welcome", url: null })
    ).toStrictEqual({ label: "Code · Welcome", service: null });
  });
});
