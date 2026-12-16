// Anonymous update counting. When the app has finished downloading an update
// that the user chose, it posts the version it runs, the version it got, the
// channel and its build. Nothing else is sent or stored: no IP address, user
// agent, cookie or identifier. A failure here never affects the update.
import { z } from "zod";

import type { D1Database } from "./d1";
import { dayOf } from "./download-stats";

export const UPDATE_COUNT_PATH = "/api/update-count";

// X.Y.Z, or X.Y.Z-nightly.YYYYMMDD.N for a nightly build.
const VERSION = /^\d{1,3}\.\d{1,3}\.\d{1,3}(?:-nightly\.\d{8}\.\d{1,4})?$/u;

const UpdateSchema = z
  .object({
    arch: z.enum(["arm64", "x64"]),
    channel: z.enum(["stable", "nightly"]),
    from: z.string().regex(VERSION),
    os: z.enum(["mac", "win"]),
    to: z.string().regex(VERSION),
  })
  .strict();

export type UpdateCount = z.infer<typeof UpdateSchema>;

/** Adds one finished update download for today. Resolves quietly if D1 fails. */
export const recordUpdate = async (
  db: D1Database,
  update: UpdateCount,
  now: Date
): Promise<void> => {
  try {
    await db
      .prepare(
        `INSERT INTO update_counts (day, from_version, to_version, channel, os, arch, count)
         VALUES (?, ?, ?, ?, ?, ?, 1)
         ON CONFLICT (day, from_version, to_version, channel, os, arch) DO UPDATE SET count = count + 1`
      )
      .bind(
        dayOf(now),
        update.from,
        update.to,
        update.channel,
        update.os,
        update.arch
      )
      .run();
  } catch {
    // Counting is best effort.
  }
};

const MAX_BODY = 512;

const reply = (status: number): Response =>
  new Response(null, { headers: { "Cache-Control": "no-store" }, status });

/** The JSON in `text`, or null when it isn't JSON (the schema then rejects it). */
const parseJson = (text: string): z.core.util.JSONType => {
  try {
    return z.json().parse(JSON.parse(text));
  } catch {
    return null;
  }
};

/** POST /api/update-count, or null for any other address. */
export const handleUpdateCount = async (
  request: Request,
  env: { readonly FEEDBACK_DB: D1Database },
  now: Date
): Promise<Response | null> => {
  if (new URL(request.url).pathname !== UPDATE_COUNT_PATH) {
    return null;
  }

  if (request.method !== "POST") {
    return new Response("Method not allowed", {
      headers: { Allow: "POST" },
      status: 405,
    });
  }

  const text = await request.text();

  if (text.length > MAX_BODY) {
    return reply(413);
  }

  const parsed = UpdateSchema.safeParse(parseJson(text));

  if (!parsed.success) {
    return reply(400);
  }

  await recordUpdate(env.FEEDBACK_DB, parsed.data, now);

  return reply(204);
};
