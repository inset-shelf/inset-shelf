---
name: versioning
description: How Inset Shelf picks its next version number (major, minor or patch), how its stable and nightly channels differ, when a change is worth a stable release, and how a release tag is made. Use when bumping `version` in apps/desktop/package.json, writing a What's new entry, preparing or discussing a release, or when anyone mentions a tag, a release, a nightly or a version number.
---

# Versioning and releases

Inset Shelf uses `MAJOR.MINOR.PATCH` version numbers in the style of [Semantic Versioning](https://semver.org), for example `0.2.0`, but **bends the rules on purpose**: it is a desktop app that updates itself, and nobody pins a version range. The number tells users how much a release matters, not whether an API stays compatible. So a small new feature goes in a PATCH, and MINOR is kept for releases worth a headline. Commit messages still follow [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) (`feat:`, `fix:`, `docs:`, …), but the commit type alone does not decide the bump; the size of the change does.

## Two channels

- **Nightly.** Every day the release workflow builds `main` when the app changed since the last release, and publishes it as a pre-release numbered `X.Y.Z-nightly.YYYYMMDD.N`. People who switch to the nightly channel in Settings get it as an update. Nobody tags a nightly: the workflow makes its tag (`vX.Y.Z-nightly.YYYYMMDD.N`) when it publishes. A manual run of the **Release** workflow builds one whenever `main` has a commit no release has yet.
- **Stable.** A stable release is offered to every installed app, nightly ones included. It starts from a pushed `vX.Y.Z` tag, or from a person running the **Release** workflow on `main` with the channel `stable` and the version typed to confirm it. That run tags the commit it builds before it starts building. Stable releases are deliberate and less frequent than merges.

`package.json` always holds a plain `X.Y.Z`. The nightly suffix exists only inside the workflow's build, which never commits it. While `package.json`'s version is already tagged, nightlies count up to the next patch (`0.3.1` tagged gives `0.3.2-nightly.…`), so the next stable release always sorts above them.

## The one hard rule

**Never create or push a stable `vX.Y.Z` tag without the user's explicit agreement in the current conversation.** A pushed `vX.Y.Z` tag signs the app, publishes a GitHub Release and, once promoted to Latest, is offered to every installed app as an update. It can't be taken back from users who already downloaded it.

**Never run the Release workflow with the channel `stable`**, not even with the user's agreement. A dry run is fine. That run builds whatever `main` is when it starts, so it can't hold the SHA the user approved. Use the tag script below, or tell the user to press the button themselves.

- Propose the tag, the exact commit (its full SHA) and the version, then wait for a clear "yes". The agreement is for that SHA only. Agreement for one tag doesn't cover another tag, a later commit, or a later conversation.
- Tag only the **latest commit of `origin/main`**, after `git fetch origin main`. Never tag a feature branch, an older commit or a commit that isn't pushed.
- Never move, delete or re-push an existing tag. If a release is broken, fix it on `main` and release the next patch version.
- Never create, push, move or delete a nightly tag (`v*-nightly.*`) or the `nightly` release by hand. Only the release workflow makes them, and installed nightly apps read their updates from the `nightly` release.

## Which number to bump

Only `apps/desktop/package.json`'s `version` is a release version. `apps/web` and `packages/ui` are private workspace packages; leave their versions alone.

The test for MINOR: **would you lead the release notes or the What's new entry with it?** If yes, it is MINOR. If it is a fix or one more small thing among several, it is PATCH. When in doubt between the two, choose PATCH.

| Change since the last release | Typical commit | Bump |
| --- | --- | --- |
| Something users relied on stops working or works differently: a removed control or shortcut, settings or saved data that don't carry over, a dropped OS version, an update path that needs a manual reinstall | `feat!:` / `fix!:` or a `BREAKING CHANGE:` footer | **MINOR** (MAJOR only if it is also a redesign or forces users to migrate) |
| A headline capability, or a noticeably changed behaviour of the shelf | a bigger `feat:` | **MINOR** |
| Bug fixes, security fixes, performance, dependency updates, and small or incremental features | `fix:`, `perf:`, `deps`, small `feat:` | **PATCH** |
| Nothing users notice: docs, CI, tests and the website, which never reach the app, and refactors or build changes, which reach nightly users but call for no stable release on their own | `docs:`, `ci:`, `test:`, `chore:`, `refactor:`, `style:`, `build:` | no stable release |
| The first public release, and later only a redesign or a change that forces users to migrate |  | **MAJOR** |

Take the highest row any commit since the last tag reaches, bump that number once, and reset the numbers to its right to zero (`0.2.3` → `0.3.0`, `1.4.2` → `2.0.0`). Don't bump once per commit.

Find what changed since the last release:

```sh
git fetch origin main --tags
# --tags: tags the workflow makes are lightweight. Stop if there is none, rather than log all of history.
# --exclude: skip the nightly tags, so this finds the last stable release.
LAST="$(git describe --tags --abbrev=0 --match 'v[0-9]*' --exclude '*-*' origin/main)" || { echo "No release tag found"; exit 1; }
git log --oneline "$LAST..origin/main"
```

### Moving to 1.0.0

The first public release is `1.0.0`. Moving there is the user's decision, made when they consider the app stable; suggest it, never do it on your own. Until then the major number stays `0`. After `1.0.0` the major number changes only for a redesign or a change that forces users to migrate, and breaking changes bump MINOR.

### What this project doesn't use

- **Pre-release versions you pick by hand** (`1.0.0-beta.1`) and **build metadata** (`1.0.0+42`). The only pre-releases are the nightlies, which the workflow numbers itself. The What's new test only accepts `X.Y.Z` in `package.json`.
- **A "build" number.** In SemVer the third number is PATCH. Builds from `main` before versioned releases were numbered `0.1.<run number>`; that scheme is retired, and versions must stay above `0.1.x` so installed apps see them as newer.

## When to release

Don't tag a stable release for each merged PR. Every merge that changes the app reaches nightly users the next day on its own. Tag a stable release when a batch is worth it for everyone.

- **Release soon:** a security fix, a crash or data-loss fix, or a broken update path. Make it a patch release on its own, without waiting for features.
- **Release when ready:** one or more finished and tested features, or a useful batch of small ones, or a useful batch of fixes, ideally after nightly users have run them for a few days.
- **Don't release:** only docs, CI, tests, the website or refactors changed. The website deploys on its own. Docs, CI, tests and the website build no nightly either, but a refactor or build change that touches the app does, and its notes say "Internal changes only".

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

The tag goes on the approved SHA, never on whatever `origin/main` is when the command runs: two commits with the same version both pass the release workflow's tag check, so only this check keeps code nobody approved out of the update feed. Use annotated tags (`-a`): they record who tagged and when, which Git recommends for releases. A release started from the workflow's button gets a lightweight tag instead, which the workflow creates on the commit it builds before it starts building. The tag name is `v` plus the exact version; the release workflow fails when they differ. The workflow then builds, signs, publishes the release with its changelog, marks the highest `vX.Y.Z` as Latest, and offers it to nightly installs too. Tell the user to watch the **Release** workflow run, and report its result rather than assuming it passed.

If pushing a tag is blocked in this environment (cloud sessions may only push their working branch), don't look for another way. Give the user the commands above to run themselves.
