import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { devNull, tmpdir } from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

const CLI = path.join(import.meta.dirname, "cli.ts");

const env = {
  ...process.env,
  GIT_COMMITTER_EMAIL: "test@example.com",
  GIT_COMMITTER_NAME: "Test",
  GIT_CONFIG_GLOBAL: devNull,
  GIT_CONFIG_NOSYSTEM: "1",
};

let repo = "";

const git = (args: readonly string[], author = "Levin"): string =>
  execFileSync("git", args, {
    cwd: repo,
    encoding: "utf-8",
    env: { ...env, GIT_AUTHOR_EMAIL: "a@example.com", GIT_AUTHOR_NAME: author },
  }).trim();

/** Commits one file change and returns the commit. */
const change = (file: string, subject: string, author?: string): string => {
  mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
  writeFileSync(path.join(repo, file), `${subject}\n`, { flag: "a" });
  git(["add", "--all"]);
  git(["commit", "--quiet", "--message", subject], author);

  return git(["rev-parse", "HEAD"]);
};

/** Runs the cli with the published releases' tags piped in, as `gh release list` prints them. */
const piped = (tags: readonly string[], ...args: string[]): string =>
  execFileSync(process.execPath, [CLI, ...args], {
    cwd: path.join(repo, "apps"),
    encoding: "utf-8",
    env,
    input: tags.length === 0 ? "" : `${tags.join("\n")}\n`,
  }).trim();

const cli = (...args: string[]): string => piped([], ...args);

const releasedIn = (rev: string, tags: readonly string[]): string =>
  piped(tags, "released-in", rev);

/** Every tag in the repository published, with the feed's and the legacy one among them. */
const PUBLISHED = ["nightly", "v0.3.1", "v0.3.2-nightly.20261129.5", "preview"];

describe("release cli", () => {
  let outsideOnly = "";
  let nightlyBuilt = "";

  beforeAll(() => {
    repo = mkdtempSync(path.join(tmpdir(), "inset-release-"));
    git(["init", "--quiet", "--initial-branch=main"]);
    change("apps/desktop/src/shelf.ts", "feat(shelf): first release (#1)");
    git(["tag", "v0.3.1"]);
    change("apps/web/app/page.tsx", "feat(web): a new page (#2)");
    change("apps/desktop/AGENTS.md", "docs(desktop): a contributor note (#5)");
    outsideOnly = change(
      "apps/desktop/src/shelf.test.ts",
      "fix(shelf): a test only (#3)"
    );
    nightlyBuilt = change(
      "pnpm-lock.yaml",
      "chore(deps): bump zod from 4.6.6 to 4.6.7 (#4)",
      "dependabot[bot]"
    );
    git(["tag", "v0.3.2-nightly.20261129.5"]);
    change("apps/desktop/src/drawing.ts", "fix(drawing): keep the stroke (#6)");
    change(
      "apps/desktop/scripts/screens.ts",
      "feat(screens): a new scene (#7)"
    );
    change("apps/desktop/scripts/e2e/run.ts", "fix(e2e): wait longer (#8)");
  });

  afterAll(() => {
    rmSync(repo, { force: true, recursive: true });
  });

  it("sees no app change when only the website, contributor docs and tests changed", () => {
    expect(cli("app-changed", "v0.3.1", outsideOnly)).toBe("false");
  });

  it("sees an app change once an app file or the lockfile changed", () => {
    expect(cli("app-changed", "v0.3.2-nightly.20261129.5")).toBe("true");
    expect(cli("app-changed", "v0.3.1")).toBe("true");
  });

  it("treats a first build, with no tag before it, as changed", () => {
    expect(cli("app-changed", "")).toBe("true");
  });

  it("starts a nightly's changes at the nearest published release of either channel, and a stable's at the last stable", () => {
    expect(piped(PUBLISHED, "previous-tag", "nightly")).toBe(
      "v0.3.2-nightly.20261129.5"
    );
    expect(piped(PUBLISHED, "previous-tag", "stable")).toBe("v0.3.1");
  });

  it("finds the last published stable at a commit, its own tag included", () => {
    expect({
      atTag: piped(PUBLISHED, "last-stable", "v0.3.1"),
      later: piped(PUBLISHED, "last-stable"),
      none: cli("last-stable"),
    }).toStrictEqual({ atTag: "v0.3.1", later: "v0.3.1", none: "" });
  });

  it("skips a tag whose release never published, and the feed's tag, as a release's base", () => {
    // v0.3.2's packaging failed, so no user has it; the feed's release is not a release.
    git(["tag", "v0.3.2", "HEAD~2"]);
    git(["tag", "nightly", "HEAD"]);

    try {
      expect({
        base: piped(PUBLISHED, "previous-tag", "nightly"),
        none: cli("previous-tag", "nightly"),
        stable: piped(PUBLISHED, "previous-tag", "stable"),
        notes: piped(
          PUBLISHED,
          "notes",
          "nightly",
          "--version",
          "0.3.3-nightly.20261130.9"
        )
          .split("\n")
          .find((line) => line.startsWith("## ")),
      }).toStrictEqual({
        base: "v0.3.2-nightly.20261129.5",
        none: "",
        notes: "## Changes since v0.3.2-nightly.20261129.5",
        stable: "v0.3.1",
      });
    } finally {
      git(["tag", "--delete", "v0.3.2", "nightly"]);
    }
  });

  it("refuses a commit the newest release of either channel already has", () => {
    expect({
      built: releasedIn(nightlyBuilt, PUBLISHED),
      newer: releasedIn("HEAD", PUBLISHED),
      none: releasedIn(outsideOnly, []),
      older: releasedIn(outsideOnly, PUBLISHED),
    }).toStrictEqual({
      built: "v0.3.2-nightly.20261129.5",
      newer: "",
      none: "",
      older: "v0.3.2-nightly.20261129.5",
    });
  });

  it("fails rather than allow a build when the newest release's tag is unknown", () => {
    expect(() => releasedIn("HEAD", ["v9.9.9"])).toThrow(/v9\.9\.9/u);
  });

  it("numbers a nightly after the highest published stable", () => {
    expect(piped(PUBLISHED, "nightly-version", "9", "0.3.1")).toMatch(
      /^0\.3\.2-nightly\.\d{8}\.9$/u
    );
  });

  it("numbers a nightly below a stable tag still packaging", () => {
    git(["tag", "v0.3.2", "HEAD"]);

    try {
      expect(piped(PUBLISHED, "nightly-version", "9", "0.3.1")).toMatch(
        /^0\.3\.2-nightly\.\d{8}\.9$/u
      );
    } finally {
      git(["tag", "--delete", "v0.3.2"]);
    }
  });

  it("releases a stable version only when the push bumped it above the published ones", () => {
    expect({
      bumped: piped(PUBLISHED, "stable-skip", "0.3.2", "0.3.1"),
      dryRun: piped(PUBLISHED, "stable-skip", "0.3.1"),
      unchanged: piped(PUBLISHED, "stable-skip", "0.3.2", "0.3.2"),
    }).toStrictEqual({
      bumped: "",
      dryRun: "v0.3.1 is already published.",
      unchanged: "The version stayed 0.3.2.",
    });
  });

  it("lists only commits that touched the app", () => {
    const notes = cli(
      "notes",
      "nightly",
      "--version",
      "0.3.2-nightly.20261130.9",
      "--since",
      "v0.3.1"
    );

    expect(notes).toContain("- Keep the stroke ([#6]");
    expect(notes).toContain("- Bump zod from 4.6.6 to 4.6.7 ([#4]");

    for (const outside of [
      "new page",
      "test only",
      "new scene",
      "wait longer",
    ]) {
      expect(notes).not.toContain(outside);
    }
  });

  it("defaults a nightly's notes to the changes since the previous published release", () => {
    const notes = piped(
      PUBLISHED,
      "notes",
      "nightly",
      "--version",
      "0.3.2-nightly.20261130.9"
    );

    expect(notes).toContain("## Changes since v0.3.2-nightly.20261129.5");
    expect(notes).not.toContain("Bump zod");
  });
});
