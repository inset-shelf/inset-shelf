import type { SectionSummary } from "@shared/contracts";
import { SectionIdSchema } from "@shared/shelf";
import { describe, expect, it } from "vite-plus/test";

import {
  findHashMention,
  hashSuggestions,
  optionAt,
  optionCount,
  stripHashMention,
} from "./hash-mention";

const section = (name: string): SectionSummary => ({
  id: SectionIdSchema.parse(crypto.randomUUID()),
  name,
});

const sections = [
  section("Inbox"),
  section("Work notes"),
  section("Work"),
  section("Ideas"),
];

describe(findHashMention, () => {
  it("finds a bare # or #query at the start or after whitespace", () => {
    expect(findHashMention("#")).toStrictEqual({ query: "", start: 0 });
    expect(findHashMention("#wo")).toStrictEqual({ query: "wo", start: 0 });
    expect(findHashMention("buy milk #")).toStrictEqual({
      query: "",
      start: 9,
    });
    expect(findHashMention("buy milk #id")).toStrictEqual({
      query: "id",
      start: 9,
    });
  });

  it("finds the last #query on a multi-line or multi-tag note", () => {
    expect(findHashMention("line 1\n#id")).toStrictEqual({
      query: "id",
      start: 7,
    });
    expect(findHashMention("#one #two")).toStrictEqual({
      query: "two",
      start: 5,
    });
  });

  it("ignores # followed by space or ##", () => {
    expect(findHashMention("# ")).toBeNull();
    expect(findHashMention("# Work")).toBeNull();
    expect(findHashMention("buy milk # ")).toBeNull();
    expect(findHashMention("##")).toBeNull();
  });

  it("ignores mid-word #", () => {
    expect(findHashMention("C#")).toBeNull();
    expect(findHashMention("issue#123")).toBeNull();
  });
});

describe(hashSuggestions, () => {
  it("lists all sections for a bare #", () => {
    const result = hashSuggestions("buy milk #", sections, true);

    expect(result?.rows).toHaveLength(4);
    expect(result?.create).toBeFalsy();
  });

  it("filters sections and offers creating a new one when no exact match exists", () => {
    const result = hashSuggestions("buy milk #id", sections, true);

    expect(result?.rows.map((row) => row.section.name)).toStrictEqual([
      "Ideas",
    ]);
    expect(result?.create).toBeTruthy();
  });

  it("stays open on an exact match so the user can pick it from the popover", () => {
    const result = hashSuggestions("buy milk #Ideas", sections, true);

    expect(result?.rows.map((row) => row.section.name)).toStrictEqual([
      "Ideas",
    ]);
    expect(result?.create).toBeFalsy();
  });

  it("stays open when multiple sections match and puts the exact match first", () => {
    const result = hashSuggestions("buy milk #Work", sections, true);

    expect(result?.rows.map((row) => row.section.name)).toStrictEqual([
      "Work",
      "Work notes",
    ]);
    expect(result?.create).toBeFalsy();
  });

  it("closes when spaces are typed after an unmatched hashtag", () => {
    expect(hashSuggestions("#todo call mom", sections, true)).toBeNull();
    expect(
      hashSuggestions("buy milk #work n", sections, true)?.rows.map(
        (row) => row.section.name
      )
    ).toStrictEqual(["Work notes"]);
  });

  it("hides the create option when allowCreate is false", () => {
    expect(hashSuggestions("#NewOne", sections, false)).toBeNull();
    expect(hashSuggestions("#NewOne", sections, true)?.create).toBeTruthy();
  });
});

describe(stripHashMention, () => {
  it("removes the active #query and trailing space before it", () => {
    expect(stripHashMention("#wo", { query: "wo", start: 0 })).toBe("");
    expect(stripHashMention("buy milk #wo", { query: "wo", start: 9 })).toBe(
      "buy milk"
    );
    expect(stripHashMention("line 1\n#wo", { query: "wo", start: 7 })).toBe(
      "line 1"
    );
  });
});

describe("Add as Feedback", () => {
  it("is the first choice while no section matches", () => {
    const result = hashSuggestions("Slow capture #fe", sections, true, true);

    expect(result?.feedback).toBeTruthy();
    expect(result === null ? null : optionAt(result, 0)).toStrictEqual({
      kind: "feedback",
    });
  });

  it("replaces Create section for #feedback itself", () => {
    const result = hashSuggestions("#feedback", sections, true, true);

    expect(result === null ? null : optionCount(result)).toBe(1);
    expect(result?.create).toBeFalsy();
  });

  it("is not offered where the field doesn't allow it", () => {
    expect(
      hashSuggestions("#feedback", sections, true, false)?.feedback
    ).toBeFalsy();
  });

  it("comes after the sections that match, so #f still picks Finance", () => {
    const finance = section("Finance");
    const result = hashSuggestions("#f", [...sections, finance], true, true);

    expect(
      result === null ? null : [optionAt(result, 0), optionAt(result, 1)]
    ).toStrictEqual([
      { kind: "section", section: finance },
      { kind: "feedback" },
    ]);
  });
});
