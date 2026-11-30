# Contributing to Inset Shelf

For a bug, open an issue with the app version, operating system, and the shortest sequence that shows the problem. For a feature, describe what you were trying to do and where the current workflow fell short. Use sample text and files when sharing captures. Report suspected vulnerabilities through the [security policy](SECURITY.md).

## Run the project

Install [Vite+](https://viteplus.dev) and run `vp install` in the repository root. The workspace uses Node 24 and pnpm 12. To start the desktop app, run `vp run dev` in `apps/desktop`. To start the website, run the same command in `apps/web`. Both use the components in `packages/ui`.

## Open a pull request

Only repository collaborators can open pull requests. Anyone can [report a bug or suggest a feature](https://github.com/levinbaenninger/inset-shelf/issues/new/choose).

1. Create a branch from `main` in this repository and make your change.
2. Run the checks from the repository root.

   ```sh
   vp check
   vp run typecheck
   vp test
   vp run build
   ```

3. Open a PR against `main`. Describe the user-visible change, the commands you ran, and which platform you tried. For capture or clipboard changes, the [desktop verification instructions](#verify-on-the-real-macos-desktop) describe the permissions and clipboard effects of the macOS test.
4. Before merge, bring the branch up to date with `main`, resolve review conversations, and obtain one approving review. Pushing code changes dismisses earlier approvals. The macOS and Windows packages and the Cloudflare website preview must pass for the latest commit, including on docs-only changes.

Contributions to the project's own code use the [MIT license](LICENSE). When bringing in third-party code or assets, identify their source and include their license notices. The [code of conduct](CODE_OF_CONDUCT.md) applies to issues and pull requests.

## Test the desktop app

In `apps/desktop`, `vp run screens` builds, then renders the shelf, the window-link picker, the drawing window, the setup window, the settings window and the tutorial's checklist, tips and walkthrough in their main states, light and dark, in Playwright's Chromium with a fake preload bridge and sample data. It writes PNGs to `apps/desktop/release/screens/` and fails a scene that overflows at 360×620 or whose check fails (the `#` section, layered `Esc`, `⌘Z` after removing a step). `SCREENS=details` renders only the scenes with that word in their name.

To build installers on your machine, run `vp run package:mac` on macOS or `vp run package:win` on Windows in `apps/desktop`. The files land in `apps/desktop/release/`.

### Verify on the real macOS desktop

`apps/desktop/scripts/e2e/verify-macos.ts` drives the real app from outside with real Shift taps, clicks and drags, and with the real clipboard. It opens its own small text app as "the app in front" and sends keys only while that app is in front.

```sh
cd apps/desktop
node scripts/e2e/verify-macos.ts dev       # builds, then tests out/ with Electron
vp run package:e2e && node scripts/e2e/verify-macos.ts packaged
```

The script takes over the mouse and keyboard for about three minutes and overwrites the clipboard. At the end it puts back plain text it found there, but not images or files. The terminal needs **Accessibility** access, Xcode command line tools must be installed for `swiftc`, and the app under test needs **Screen & System Audio Recording** access. It writes every result and the event log to a temporary folder and prints the path.

## Release

`.github/workflows/release.yml` publishes two channels to GitHub Releases: stable and nightly. Only a pushed `vX.Y.Z` tag or a nightly run signs and publishes; pushes to `main` and pull requests build and test without secrets.

### Stable

A pushed `vX.Y.Z` tag releases a stable version. To release, set `version` in `apps/desktop/package.json` (for example `0.2.0`) and add that version's entry to `apps/desktop/src/main/shelf-whats-new.ts`: what changed, and spotlight steps for any new control on the shelf. The tests fail while the version has no entry. Merge it to `main`, then tag that exact merged commit, not whatever your checkout points at, as in the [versioning skill](.claude/skills/versioning/SKILL.md#making-the-release-only-after-the-user-agreed): `git tag -a v0.2.0 <sha> -m "Inset Shelf v0.2.0" && git push origin v0.2.0`. The workflow fails when the tag and the version differ. The release stays a draft until every file is uploaded. A last job, which runs for one tag at a time, then marks the highest published `vX.Y.Z` as **Latest**, so re-running an old tag or two tags publishing at once never moves it back. Earlier builds from `main` were numbered `0.1.<run number>`, so the first tagged release must be at least `0.2.0` for installed apps to see it as newer.

### Nightly

Every day at 02:17 UTC the workflow builds `main` when the app changed since the last published release of either channel. Running the **Release** workflow by hand builds a nightly of any commit that no published release has yet. Neither publishes a commit the newest release of either channel already contains, which the workflow checks once more right before publishing, so re-running an old run publishes nothing. Its **Dry run** option builds without the signing key, publishes nothing, and works from any branch. To pause the daily runs, set the repository variable `PAUSE_NIGHTLY` to `true`. Manual runs still work.

A nightly's version is `X.Y.Z-nightly.YYYYMMDD.N`, with the date in UTC and N the workflow's run number. `X.Y.Z` is `package.json`'s version while it is above the highest stable tag, and otherwise that tag's next patch, so the next stable release always sorts above its nightlies. The workflow sets this version only inside the build and never commits it. Each nightly is a pre-release tagged `v<version>`, so it never becomes **Latest**.

### Release notes and update feeds

Each release's page is its changelog. A stable release starts with its What's new entry. Every release then lists the features, fixes and dependency updates since the previous release, grouped by their Conventional Commit type and linked to their pull requests: since the last stable tag for a stable release, since the last published release of either channel for a nightly, so a tag whose release failed to publish is skipped. The notes read each commit's subject, which on `main` is the squash merge's title, so a pull request's title must be a Conventional Commit (`feat(shelf): …`, `fix: …`); other titles are left out. When the app changed but no commit is a feature, fix or dependency update, the notes say "Internal changes only". Only commits that touch the app count, as listed in `APP_PATHS` in `apps/desktop/scripts/release/cli.ts`; the same list decides whether a scheduled nightly builds. To preview the notes, run `node apps/desktop/scripts/release/cli.ts notes stable --version 0.3.1 --rev v0.3.1` from the repository root. A nightly's notes read the published releases' tags on stdin, as the usage at the top of `cli.ts` shows.

Installed apps on the stable channel read `latest-mac.yml` and `latest.yml` from `/releases/latest/download` when the user checks for updates. Apps on the nightly channel read `nightly-mac.yml` and `nightly.yml` from the `nightly` release (**Nightly update feed**). After every release, the workflow points that feed at the highest published release of either channel, so nightly users get each stable release too, and the feed never moves back. Never delete the `nightly` release. CI rewrites the files each feed names into full links to their own release, so a feed an app has read stays valid after a newer release replaces it. Each stable release also carries `SHA256SUMS.txt` and the installers as `Inset-Shelf-mac-arm64.dmg`, `Inset-Shelf-mac-x64.dmg` and `Inset-Shelf-win-x64.exe`, which `/releases/latest/download/<name>` always serves from the newest release. A nightly carries `SHA256SUMS.txt` and its installers under their versioned names only.

The `preview` release (**Legacy update feed**) is no longer updated. Apps installed before versioned releases still read it, so they need one manual install of a current build.

The macOS job signs with the shared certificate from the `MAC_SIGNING_P12_BASE64` and `MAC_SIGNING_P12_PASSWORD` secrets, through `apps/desktop/scripts/import-signing-key.sh` and the `apps/desktop/scripts/sign-mac.ts` hook, and fails without them. A dry run and the CI workflow get no secrets and sign ad hoc. A local `vp run package:mac` signs with the certificate when its keychain (`~/Library/Keychains/inset-signing.keychain-db`) is on the machine, and ad hoc otherwise.
