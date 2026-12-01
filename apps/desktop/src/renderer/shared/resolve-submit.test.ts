import type { SectionSummary } from "@shared/contracts";
import { SectionIdSchema, TEXT_MAX } from "@shared/shelf";
import { describe, expect, it } from "vite-plus/test";

import { resolveSubmit } from "./resolve-submit";

const groceries: SectionSummary = {
  id: SectionIdSchema.parse(crypto.randomUUID()),
  name: "Groceries",
};

describe(resolveSubmit, () => {
  it("saves untagged text as it is, cut to the text limit", () => {
    expect(resolveSubmit("Milk", [groceries], false)).toStrictEqual({
      markdown: "Milk",
    });
    expect(
      resolveSubmit("x".repeat(TEXT_MAX + 5), [], false)?.markdown
    ).toHaveLength(TEXT_MAX);
  });

  it("strips a trailing #tag and names its section", () => {
    expect(resolveSubmit("Milk #groceries", [groceries], false)).toStrictEqual({
      markdown: "Milk",
      sectionId: groceries.id,
    });
  });

  it("has nothing to save for a tag alone", () => {
    expect(resolveSubmit("#Groceries", [groceries], false)).toBeNull();
  });

  it("saves a tag alone when the capture may be empty, as with a selection", () => {
    expect(resolveSubmit("#Groceries", [groceries], true)).toStrictEqual({
      markdown: "",
      sectionId: groceries.id,
    });
  });
});
