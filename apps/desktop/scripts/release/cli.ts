// The release workflow's git side. Run from anywhere in the repository:
//
//   node apps/desktop/scripts/release/cli.ts nightly-version <run number> <package version>
//   node apps/desktop/scripts/release/cli.ts previous-tag <stable|nightly> [rev]
//   node apps/desktop/scripts/release/cli.ts app-changed <since tag> [rev]
//   <release tags, one per line> | node apps/desktop/scripts/release/cli.ts released-in [rev]
//   node apps/desktop/scripts/release/cli.ts notes <stable|nightly> --version <x> [--since <tag>] [--rev <rev>]

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

import { shelfReleaseNotes } from "../../src/main/shelf-whats-new.ts";
import { releaseNotes } from "./notes.ts";
import type { Commit } from "./notes.ts";
import { newestRelease, nightlyVersion } from "./versions.ts";

const REPO_URL = "https://github.com/levinbaenninger/inset-shelf";

/**
 * What ships in the app. Builds, notes and the nightly's "anything new?" all
 * count only commits that touch these paths.
 */
const APP_PATHS = [
  "apps/desktop",
  "packages/ui",
  "pnpm-lock.yaml",
  "package.json",
  "pnpm-workspace.yaml",
  ":(exclude,glob)**/*.test.ts",
  ":(exclude,glob)**/*.test.tsx",
  ":(exclude)apps/desktop/scripts/e2e",
  ":(exclude)apps/desktop/scripts/fixtures",
  ":(exclude)apps/desktop/scripts/release",
  ":(exclude)apps/desktop/scripts/screens.ts",
];

const ROOT = execFileSync("git", ["rev-parse", "--show-toplevel"], {
  encoding: "utf-8",
}).trim();

/** Git run from the top of the repository, where APP_PATHS start. */
const git = (...args: string[]): string =>
  execFileSync("git", args, { cwd: ROOT, encoding: "utf-8" }).trimEnd();

/**
 * The tag the release's changes start after: the nearest stable `vX.Y.Z`
 * before a stable release, or the nearest `v*` tag of either channel for a
 * nightly. Undefined when there is none.
 */
const previousTag = (
  channel: "stable" | "nightly",
  rev: string
): string | undefined => {
  try {
    return channel === "stable"
      ? git(
          "describe",
          "--tags",
          "--abbrev=0",
          "--match=v[0-9]*",
          "--exclude=*-*",
          `${rev}^`
        )
      : git("describe", "--tags", "--abbrev=0", "--match=v[0-9]*", rev);
  } catch {
    return undefined;
  }
};

/** Whether `ancestor` is `rev` or in its history. Fails for a name git doesn't know. */
const isAncestor = (ancestor: string, rev: string): boolean => {
  try {
    git("merge-base", "--is-ancestor", ancestor, rev);

    return true;
  } catch (error) {
    if (error instanceof Error && "status" in error && error.status === 1) {
      return false;
    }

    throw error;
  }
};

const appCommits = (since: string | undefined, rev: string): Commit[] =>
  git(
    "log",
    "--format=%H%x1f%an%x1f%s",
    since === undefined ? rev : `${since}..${rev}`,
    "--",
    ...APP_PATHS
  )
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => {
      const [sha = "", author = "", subject = ""] = line.split("\u001F");

      return { author, sha, subject };
    });

const parseChannel = (value: string | undefined): "stable" | "nightly" => {
  if (value !== "stable" && value !== "nightly") {
    throw new Error(`Expected stable or nightly, not ${value}`);
  }

  return value;
};

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    rev: { default: "HEAD", type: "string" },
    since: { type: "string" },
    version: { type: "string" },
  },
});

const [command = "", first, second] = positionals;

switch (command) {
  case "nightly-version": {
    const run = Number(first);

    if (!Number.isInteger(run) || run < 1) {
      throw new Error(`Expected a run number, not ${first}`);
    }

    console.log(
      nightlyVersion({
        date: new Date(),
        packageVersion: second ?? "",
        run,
        tags: git("tag", "--list").split("\n"),
      })
    );
    break;
  }

  case "previous-tag": {
    console.log(previousTag(parseChannel(first), second ?? "HEAD") ?? "");
    break;
  }

  case "app-changed": {
    const changed =
      first === undefined ||
      first === "" ||
      git(
        "diff",
        "--name-only",
        first,
        second ?? "HEAD",
        "--",
        ...APP_PATHS
      ) !== "";

    console.log(changed);
    break;
  }

  // A nightly of a commit some release already has would publish old code as
  // the newest, as a re-run of an old run would. Prints that release, or nothing.
  case "released-in": {
    const newest = newestRelease(readFileSync(0, "utf-8").split("\n"));
    const rev = first ?? "HEAD";

    console.log(newest !== undefined && isAncestor(rev, newest) ? newest : "");
    break;
  }

  case "notes": {
    const channel = parseChannel(first);
    const { rev, version } = values;

    if (version === undefined) {
      throw new Error("notes needs --version");
    }

    const since = values.since ?? previousTag(channel, rev);

    const common = {
      commits: appCommits(since, rev),
      repoUrl: REPO_URL,
      since,
      version,
    };

    process.stdout.write(
      channel === "stable"
        ? releaseNotes({
            ...common,
            channel,
            downloads: readFileSync(
              path.join(ROOT, ".github/release-notes.md"),
              "utf-8"
            ),
            whatsNew: shelfReleaseNotes,
          })
        : releaseNotes({
            ...common,
            channel,
            sha: git("rev-parse", `${rev}^{commit}`),
          })
    );
    break;
  }

  default: {
    throw new Error(`Unknown command ${command}. See the usage at the top.`);
  }
}
