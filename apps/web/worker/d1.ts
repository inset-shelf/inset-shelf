// The parts of Cloudflare's D1 and static-assets bindings this Worker uses,
// typed here so the site needs no @cloudflare/workers-types. Rows come back
// untyped; the Worker parses them with its own schema.

export interface D1PreparedStatement {
  bind: (...values: (string | number | null)[]) => D1PreparedStatement;
  run: () => Promise<object>;
  all: () => Promise<{ readonly results: readonly object[] }>;
}

export interface D1Database {
  prepare: (query: string) => D1PreparedStatement;
  batch: (statements: D1PreparedStatement[]) => Promise<readonly object[]>;
}

export interface Fetcher {
  fetch: (request: Request) => Promise<Response>;
}
