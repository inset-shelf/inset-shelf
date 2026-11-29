---
name: versioning
description: How Inset Shelf picks its next version number (major, minor or patch), when a change is worth a release, and how a release tag is made. Use when bumping `version` in apps/desktop/package.json, writing a What's new entry, preparing or discussing a release, or when anyone mentions a tag, a release or a version number.
---

# Versioning and releases

Inset Shelf follows [Semantic Versioning 2.0.0](https://semver.org): `MAJOR.MINOR.PATCH`, for example `0.2.0`. Commit messages already follow [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) (`feat:`, `fix:`, `docs:`, …), and the commit types since the last tag decide the bump.

## The one hard rule

**Never create or push a tag without the user's explicit agreement in the current conversation.** A pushed `v*` tag signs the app, publishes a GitHub Release and, once promoted to Latest, is offered to every installed app as an update. It can't be taken back from users who already downloaded it.

- Propose the tag, the exact commit (its full SHA) and the version, then wait for a clear "yes". The agreement is for that SHA only. Agreement for one tag doesn't cover another tag, a later commit, or a later conversation.
- Tag only the **latest commit of `origin/main`**, after `git fetch origin main`. Never tag a feature branch, an older commit or a commit that isn't pushed.
- Never move, delete or re-push an existing tag. If a release is broken, fix it on `main` and release the next patch version.

## Which number to bump

Only `apps/desktop/package.json`'s `version` is a release version. `apps/web` and `packages/ui` are private workspace packages; leave their versions alone.

For a desktop app, the "public API" SemVer talks about is what users and their machines rely on: the shelf's controls and shortcuts, saved settings and shelf data, the update feed, and the supported operating systems.

| Change since the last release | Commit type | Before 1.0.0 | From 1.0.0 |
| --- | --- | --- | --- |
| Something users relied on stops working or works differently: a removed control or shortcut, settings or saved data that don't carry over, a dropped OS version, an update path that needs a manual reinstall | `feat!:` / `fix!:` or a `BREAKING CHANGE:` footer | **MINOR** | **MAJOR** |
| Something new users can do, or a noticeably changed behaviour that doesn't break anything | `feat:` | **MINOR** | **MINOR** |
| Bug fixes, security fixes, performance, dependency updates that ship in the app | `fix:`, `perf:`, `deps` | **PATCH** | **PATCH** |
| Nothing in the shipped app changes: docs, CI, tests, the website, refactors | `docs:`, `ci:`, `test:`, `chore:`, `refactor:`, `style:` | no release | no release |

Take the highest row any commit since the last tag reaches, bump that number once, and reset the numbers to its right to zero (`0.2.3` → `0.3.0`, `1.4.2` → `2.0.0`). Don't bump once per commit.

Find what changed since the last release:

```sh
git fetch origin main --tags
# --tags: the release tags are lightweight. Stop if there is none, rather than log all of history.
LAST="$(git describe --tags --abbrev=0 --match 'v[0-9]*' origin/main)" || { echo "No release tag found"; exit 1; }
git log --oneline "$LAST..origin/main"
```

### Before 1.0.0

SemVer says anything may change while the major version is 0. This project uses the common convention (npm's and Cargo's caret ranges read it the same way): a breaking change bumps MINOR, everything else follows the table. Moving to `1.0.0` is the user's decision, made when they consider the app stable; suggest it, never do it on your own.

### What this project doesn't use

- **Pre-release versions** (`1.0.0-beta.1`) and **build metadata** (`1.0.0+42`). The What's new test only accepts `X.Y.Z`, the release workflow reads `latest*.yml` (electron-builder writes `beta*.yml` for a beta), and the Latest promotion skips pre-releases. Adding a beta channel means changing all three first.
- **A "build" number.** In SemVer the third number is PATCH. Builds from `main` before versioned releases were numbered `0.1.<run number>`; that scheme is retired, and versions must stay above `0.1.x` so installed apps see them as newer.

## When to release

A release is worth it when users get something from it. Not every merge needs one.

- **Release soon:** a security fix, a crash or data-loss fix, or a broken update path. Make it a patch release on its own, without waiting for features.
- **Release when ready:** one or more `feat:` changes that are finished and tested, or a useful batch of fixes.
- **Don't release:** only docs, CI, tests, the website or refactors changed. The website deploys on its own.

Before proposing a tag, check that:

1. `version` in `apps/desktop/package.json` is bumped as above, in a PR merged to `main`. The bump goes in the PR, never in a commit pushed straight to `main`.
2. `apps/desktop/src/main/shelf-whats-new.ts` has an entry for that version, newest first, written for the person using the app, with spotlight steps for any new control on the shelf. `shelf-whats-new.test.ts` fails without it.
3. CI passed for that commit on `main`, including the macOS and Windows packages.
4. No tag for that version exists yet, on GitHub or locally: `git ls-remote --tags origin "v$VERSION"` and `git tag -l "v$VERSION"` both print nothing.

## Making the release (only after the user agreed)

Every step stops the release when it fails, so nothing is pushed unless the tag was just made on the approved commit:

```sh
APPROVED=<the full SHA the user agreed to>
git fetch origin main --tags || { echo "Fetch failed: origin/main may be stale"; exit 1; }
# main moved since the agreement: stop and ask again for the new commit.
test "$(git rev-parse origin/main)" = "$APPROVED" || { echo "origin/main is no longer $APPROVED"; exit 1; }
VERSION="$(git show "$APPROVED:apps/desktop/package.json" | node -p 'JSON.parse(require("fs").readFileSync(0)).version')" || { echo "No version at $APPROVED"; exit 1; }
# A tag of that name already here (local or fetched) means this version was tagged before: stop.
git tag -a "v$VERSION" "$APPROVED" -m "Inset Shelf v$VERSION" || { echo "Couldn't create v$VERSION at $APPROVED"; exit 1; }
test "$(git rev-parse "v$VERSION^{commit}")" = "$APPROVED" || { echo "v$VERSION doesn't point at $APPROVED"; exit 1; }
test -z "$(git ls-remote --tags origin "refs/tags/v$VERSION")" || { echo "v$VERSION already exists on GitHub"; exit 1; }
# Without --force, Git refuses to replace a tag someone else pushed meanwhile.
git push origin "refs/tags/v$VERSION" || { echo "Push refused"; exit 1; }
# ^{} peels the annotated tag to its commit.
test "$(git ls-remote origin "refs/tags/v$VERSION^{}" | cut -f1)" = "$APPROVED" || { echo "v$VERSION on GitHub doesn't point at $APPROVED"; exit 1; }
```

The tag goes on the approved SHA, never on whatever `origin/main` is when the command runs: two commits with the same version both pass the release workflow's tag check, so only this check keeps code nobody approved out of the update feed. Use annotated tags (`-a`): they record who tagged and when, which Git recommends for releases. The tag name is `v` plus the exact version; the release workflow fails when they differ. The workflow then builds, signs, publishes the release and marks the highest `vX.Y.Z` as Latest. Tell the user to watch the **Release** workflow run, and report its result rather than assuming it passed.

If pushing a tag is blocked in this environment (cloud sessions may only push their working branch), don't look for another way. Give the user the commands above to run themselves.
