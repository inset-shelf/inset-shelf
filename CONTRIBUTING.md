# Contributing to Inset Shelf

[Open an issue](https://github.com/levinbaenninger/inset-shelf/issues/new/choose) for a bug or a feature idea.

- For a bug, give the app version, your operating system, and the shortest steps that show the problem.
- For a feature, say what you tried to do and where the app fell short.
- Use sample text and files in anything you share.

Report a security problem privately, as the [security policy](SECURITY.md) describes.

## Run the project

1. Install [Vite+](https://viteplus.dev). It provides Node 24 and pnpm 12.
2. Run `vp install` in the repository root.
3. Run `vp run dev` in `apps/desktop` for the desktop app, or in `apps/web` for the website.

Both apps use the components in `packages/ui`.

## Open a pull request

Only repository collaborators can open pull requests.

1. Create a branch from `main` and make your change.
2. Run the checks from the repository root:

   ```sh
   vp check
   vp run typecheck
   vp test
   vp run build
   ```

3. Open a pull request against `main`. Describe the change users will see, the commands you ran, and the platform you tried it on.

Before a pull request can merge:

- The branch is up to date with `main`.
- Every review conversation is resolved.
- It has one approving review. A push with code changes dismisses earlier approvals.
- The macOS package, the Windows package and the Cloudflare preview of the website pass for the latest commit. They run on docs-only changes too.

Your contributions use the [MIT license](LICENSE). If you add third-party code or assets, name their source and include their license notices. The [code of conduct](CODE_OF_CONDUCT.md) applies to issues and pull requests.

## Test the desktop app

`vp run screens` in `apps/desktop` builds the app and takes screenshots of its windows. Each window is shown in its main states, in light and dark mode, with sample data. The PNGs go to `apps/desktop/release/screens/`.

A scene fails when it overflows the 360×620 shelf or when its own check fails. To render only some scenes, set `SCREENS` to a word in their names, for example `SCREENS=details`.

To build installers, run `vp run package:mac` on macOS or `vp run package:win` on Windows in `apps/desktop`. They go to `apps/desktop/release/`.

### Test on a real Mac

For a change to capture or the clipboard, run `scripts/e2e/verify-macos.ts`. It drives the real app from outside, with real Shift taps, clicks, drags and the real clipboard.

```sh
cd apps/desktop
node scripts/e2e/verify-macos.ts dev       # builds, then tests out/ with Electron
vp run package:e2e && node scripts/e2e/verify-macos.ts packaged
```

Before you run it:

- Give your terminal **Accessibility** access.
- Give the app under test **Screen & System Audio Recording** access.
- Install the Xcode command line tools. The script needs `swiftc`.

The script controls the mouse and keyboard for about three minutes. It overwrites your clipboard and restores only plain text afterwards, not images or files. It prints the path of a temporary folder that holds every result and the event log.

## Release

Only a maintainer can release. Follow the [versioning skill](.agents/skills/versioning/SKILL.md) to pick the version.

1. In a pull request, set `version` in `apps/desktop/package.json`.
2. In the same pull request, add an entry for that version to `apps/desktop/src/main/shelf-whats-new.ts`. Say what changed, give each change its kind (`feature`, `improvement`, `fix` or `security`), and add spotlight steps for any new control on the shelf. The tests fail until the entry exists.
3. Merge the pull request to `main`.
4. Tag the merged commit and push the tag, as in [Making the release](.agents/skills/versioning/SKILL.md#making-the-release-only-after-the-user-agreed).

The pushed `v*` tag starts `.github/workflows/release.yml`. It builds, signs and publishes the release, then marks the newest version as **Latest**. Pushes to `main` and pull requests only build and test, without secrets. The workflow's comments explain the update feed and the Latest promotion.

The macOS release job signs with the certificate in the `MAC_SIGNING_P12_BASE64` and `MAC_SIGNING_P12_PASSWORD` secrets, and fails without them. A local `vp run package:mac` signs with that certificate when `~/Library/Keychains/inset-signing.keychain-db` exists, and signs ad hoc otherwise.

Keep the `preview` release (**Legacy update feed**). Apps installed before versioned releases still read it.
