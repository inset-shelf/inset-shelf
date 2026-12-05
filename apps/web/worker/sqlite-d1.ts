// A D1 database on node:sqlite, for the Worker's tests: it runs the real migrations.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import type { D1Database, D1PreparedStatement } from "./d1";

const MIGRATIONS = path.join(import.meta.dirname, "..", "migrations");

export const sqliteD1 = (): D1Database & { readonly raw: DatabaseSync } => {
  const raw = new DatabaseSync(":memory:");

  for (const file of readdirSync(MIGRATIONS).toSorted()) {
    raw.exec(readFileSync(path.join(MIGRATIONS, file), "utf-8"));
  }

  const statement = (
    query: string,
    values: readonly (string | number | null)[] = []
  ): D1PreparedStatement => ({
    all: async () =>
      await Promise.resolve({ results: raw.prepare(query).all(...values) }),
    bind: (...next) => statement(query, next),
    run: async () => await Promise.resolve(raw.prepare(query).run(...values)),
  });

  return {
    batch: async (statements) =>
      await Promise.all(statements.map(async (each) => await each.run())),
    prepare: (query) => statement(query),
    raw,
  };
};
