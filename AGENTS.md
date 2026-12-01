# Inset Shelf

Inset Shelf is an Electron desktop app for macOS and Windows: select text in any app, tap Shift twice, and it saves the text beside the window you're working in, with screenshots, files and notes alongside. This pnpm monorepo holds:

- `apps/desktop`: the Electron app, the only package that ships to users.
- `apps/web`: the landing page and user docs (Next.js static export on Cloudflare).
- `packages/ui`: the shadcn components and theme both apps share.

## Tooling

Vite+ (`vp`) manages Node and pnpm. Run `vp install` at the root and `vp run <script>` inside a package. A change is done when these pass from the root:

```sh
vp check          # format and lint; `vp check --fix` repairs what it can
vp run typecheck
vp test
vp run build
```

Commit messages follow Conventional Commits, with a scope where one fits (`feat(updates): ...`).

## More context

- Running the apps, the desktop screenshot tests (`vp run screens`), the real-macOS verification script and the release pipeline: [CONTRIBUTING.md](CONTRIBUTING.md).
- Website work, including its build, its Cloudflare deploy and the app windows it draws: [apps/web/README.md](apps/web/README.md).

## Versions and releases

Before you bump a version, write a changelog entry, or prepare a release or tag, read the versioning skill at [.agents/skills/versioning/SKILL.md](.agents/skills/versioning/SKILL.md).

### Changelog and version, in every pull request

`apps/desktop/src/main/changelog.ts` holds one entry per release, newest first. It feeds the What's new card, the Changelog window and the stable release notes. `version` in `apps/desktop/package.json` is always the next unreleased version, and its entry collects the changes as they merge:

1. **A pull request users would notice** (`feat`, `fix`, `perf`, a dependency update they'd feel): add a line for it to the entry for `package.json`'s version, in the same pull request.
2. **If that version is already tagged** (`git ls-remote --tags origin "v$VERSION"` prints a line), this is the first such change since the release: bump `version` first, a patch by default, and add a new entry for it at the top.
3. **If the change is a headline** (you'd lead the release notes with it) and the pending version is only a patch bump, raise it to the next minor (`0.4.2` → `0.5.0`) and rename the entry to match. Never bump twice for one release.
4. **Docs, CI, tests, the website, refactors and build changes** leave both `version` and the changelog alone.

Write each line for someone glancing at a card: a title of two to four words, and one sentence saying what they can do now and where. The comment at the top of `changelog.ts` has the rules; `changelog.test.ts` fails while the version has no entry.

There are two channels. Merges to `main` that change the app reach Nightly users automatically, as a daily pre-release numbered `X.Y.Z-nightly.YYYYMMDD.N`. Stable releases are deliberate: don't tag one per merged pull request, tag one when a batch is worth it.

Create or push a stable `vX.Y.Z` tag only after the user explicitly agrees to that tag and commit in the current conversation: a pushed tag signs and publishes an update to every installed app, and it can't be taken back. Only the release workflow creates nightly tags.
