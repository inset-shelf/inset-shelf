import { describe, expect, it } from "vite-plus/test";

import { pageToOpen } from "./text-fragment";

const PAGE = "https://example.com/guide";

const selection = (url: string, captured: string) => ({
  captured,
  context: {
    app: "Google Chrome",
    appLink: null,
    code: null,
    title: "Guide",
    url,
  },
  links: [{ text: "Other page", url: "https://other.example/" }],
  text: "Edited text",
  via: "selection" as const,
});

const pageAtWords = (url: string, captured: string) =>
  pageToOpen(selection(url, captured));

describe("the page at a selection's words", () => {
  it("finds a short selection whole", () => {
    expect(pageAtWords(PAGE, "Ask Rieder for a quote")).toBe(
      `${PAGE}#:~:text=Ask%20Rieder%20for%20a%20quote`
    );
  });

  it("escapes the characters a text directive uses itself", () => {
    expect(pageAtWords(PAGE, "well-known, safe & sound")).toBe(
      `${PAGE}#:~:text=well%2Dknown%2C%20safe%20%26%20sound`
    );
  });

  it("escapes reserved characters, so the words can't end the fragment", () => {
    expect(pageAtWords(PAGE, "50% of #1? a=b")).toBe(
      `${PAGE}#:~:text=50%25%20of%20%231%3F%20a%3Db`
    );
  });

  it("collapses spaces and tabs as the page shows them", () => {
    expect(pageAtWords(PAGE, "  one \ttwo   three ")).toBe(
      `${PAGE}#:~:text=one%20two%20three`
    );
  });

  it("finds words over lines from the first line's start to the last line's end", () => {
    expect(
      pageAtWords(
        PAGE,
        "First paragraph starts here and runs on for quite a while longer\n\nThen the second\nand the last line ends right here"
      )
    ).toBe(
      `${PAGE}#:~:text=First%20paragraph%20starts%20here%20and%20runs%20on,and%20the%20last%20line%20ends%20right%20here`
    );
  });

  it("finds a long line by whole words at both ends", () => {
    const words =
      "The quick brown fox jumps over the lazy dog while the slow green turtle watches from the riverbank";

    expect(pageAtWords(PAGE, words)).toBe(
      `${PAGE}#:~:text=The%20quick%20brown%20fox%20jumps%20over%20the%20lazy,green%20turtle%20watches%20from%20the%20riverbank`
    );
  });

  it("keeps the page's anchor and drops a text fragment it already had", () => {
    expect(pageAtWords(`${PAGE}#setup:~:text=old%20words`, "new words")).toBe(
      `${PAGE}#setup:~:text=new%20words`
    );
  });

  it("keeps the query", () => {
    expect(pageAtWords(`${PAGE}?lang=de#top`, "Hallo")).toBe(
      `${PAGE}?lang=de#top:~:text=Hallo`
    );
  });

  it.each([
    ["no words", " \n\t "],
    ["a clipped emoji", "text \uD83D"],
    ["a first word too long to cut", `${"x".repeat(81)} and more`],
    ["a last word too long to cut", `${"word ".repeat(20)}${"y".repeat(81)}`],
  ])("opens the page as it is for %s", (_, words) => {
    expect(pageAtWords(`${PAGE}#top`, words)).toBe(`${PAGE}#top`);
  });

  it("opens the page as it is when the address would be too long", () => {
    const page = `${PAGE}?q=${"a".repeat(1960)}`;

    expect(pageAtWords(page, "words that would not fit")).toBe(page);
  });

  it("keeps a plain note and its page separate", () => {
    expect(pageToOpen({ ...selection(PAGE, "old title"), via: "typed" })).toBe(
      PAGE
    );
    expect(pageToOpen({ ...selection(PAGE, "words"), captured: null })).toBe(
      PAGE
    );
  });

  it("opens explicit links without sharing any selection text", () => {
    const item = selection(PAGE, "private text");

    expect(pageToOpen(item, PAGE)).toBe(PAGE);
    expect(pageToOpen(item, "https://other.example/")).toBe(
      "https://other.example/"
    );
    expect(
      pageToOpen(
        { ...item, text: "[Manual](https://help.example/)" },
        "https://help.example/"
      )
    ).toBe("https://help.example/");
  });

  it("rejects an unknown destination, a missing item and non-web addresses", () => {
    expect(
      pageToOpen(selection(PAGE, "words"), "https://unknown.example/")
    ).toBeNull();
    expect(pageToOpen(undefined, PAGE)).toBeNull();
    expect(pageAtWords("file:///Users/anna/a.html", "words")).toBeNull();
  });
});
