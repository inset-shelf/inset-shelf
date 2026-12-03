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

Before you bump a version, add to the changelog, or prepare a release or tag, read the versioning skill at [.agents/skills/versioning/SKILL.md](.agents/skills/versioning/SKILL.md).

### Changelog, in every pull request

`apps/desktop/src/main/changelog.ts` holds one entry per release, newest first. It feeds the What's new card, the Changelog window and the stable release notes. The entry at the top collects the changes for the next release as they merge, so the release PR only has to finish it:

1. **A pull request users would notice** (`feat`, `fix`, `perf`, a dependency update they'd feel) adds a line for its change to the top entry, in the same pull request.
2. **If the top entry's version is already released** (`git ls-remote --tags origin "v$VERSION"` prints a line), this is the first such change since the release: add a new entry above it, numbered as the next patch.
3. **Never change `version` in `apps/desktop/package.json`** outside a release PR: merging a version bump releases it. The release PR judges the release as a whole, sets `version` and renumbers the top entry to match (a minor when What's new leads with something new to try), and tidies its wording.
4. **Docs, CI, tests, the website, refactors and build changes** leave the changelog alone.

The **Changelog** workflow (`.github/workflows/changelog.yml`) does steps 1 and 2 for you: when a pull request from this repository changes the app, Pullfrog's agent checks it and, if users would notice, pushes a `chore(changelog): add #N` commit with the line to the pull request's branch. It skips drafts until they are ready, bots and release PRs. Adding the line yourself is still welcome: the agent leaves a fitting line alone. Pull your branch before you push again after its commit.

Write each line for someone glancing at a card: a title of two to four words, and one sentence saying what they can do now and where. The comment at the top of `changelog.ts` has the rules; `changelog.test.ts` fails while the released version has no entry. Entries above the installed version stay hidden in the app until it ships.

There are two channels. Merges to `main` that change the app reach Nightly users automatically, as a daily pre-release numbered `X.Y.Z-nightly.YYYYMMDD.N`. Stable releases are deliberate: merging a pull request that bumps `apps/desktop/package.json`'s `version` releases that commit to every installed app, and it can't be taken back. Prepare one when a batch is worth it, not per merged pull request.

- A version bump appears only in a release PR (`chore(release): prepare vX.Y.Z`), opened as a draft.
- Merge a pull request that changes the desktop `version`, or mark it ready, only after the user explicitly agrees to that pull request and its head SHA in the current conversation. Pullfrog and other unattended agents never do either.
- Never create, push, move or delete a release tag, and never run the Release workflow with the channel `stable` except as a dry run. The workflow makes every tag.
