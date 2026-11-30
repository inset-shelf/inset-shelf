# Inset Shelf

Setup, checks and the release workflow are in [CONTRIBUTING.md](CONTRIBUTING.md).

## Versions and releases

Follow the `versioning` skill (`.claude/skills/versioning/SKILL.md`) whenever you bump a version, write a What's new entry or prepare a release. In short:

- `MAJOR.MINOR.PATCH` on `apps/desktop/package.json`, SemVer-style but by the size of the change: fixes and small features → PATCH (the default), headline features and breaking changes → MINOR, MAJOR only for `1.0.0` (the user's call) and later redesigns or forced migrations. Docs, CI, tests and the website don't need a release.
- Two channels. Merges to `main` that change the app reach nightly users automatically, as a daily pre-release numbered `X.Y.Z-nightly.YYYYMMDD.N`. Stable releases are deliberate: don't tag one per merged PR, tag one when a batch is worth it.
- **Never create or push a stable `vX.Y.Z` tag without the user's explicit agreement in this conversation.** Only tag the latest commit of `origin/main`, and never move or delete a pushed tag. Only the release workflow creates nightly tags.
