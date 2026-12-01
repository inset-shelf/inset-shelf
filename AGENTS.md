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

Before you bump a version, write a What's new entry, or prepare a release or tag, read the versioning skill at [.agents/skills/versioning/SKILL.md](.agents/skills/versioning/SKILL.md).

There are two channels. Merges to `main` that change the app reach Nightly users automatically, as a daily pre-release numbered `X.Y.Z-nightly.YYYYMMDD.N`. Stable releases are deliberate: don't tag one per merged pull request, tag one when a batch is worth it.

Create or push a stable `vX.Y.Z` tag only after the user explicitly agrees to that tag and commit in the current conversation: a pushed tag signs and publishes an update to every installed app, and it can't be taken back. Only the release workflow creates nightly tags.

Never run the Release workflow with the channel `stable`. That run builds whatever `main` is when it starts, so it can't hold the commit the user approved. To release stable, use the tag script in the versioning skill after the user agrees, or tell the user to press the button themselves.
