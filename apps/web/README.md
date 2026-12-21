# Inset landing page

The public page for Inset: a Next.js static export with Tailwind and shadcn. It shares the button, `cn` and the app's theme with the desktop app through `@inset/ui` (`packages/ui`), and sets its own colours over that theme in `app/globals.css`.

```sh
vp install     # at the repository root
cd apps/web
vp run dev     # http://localhost:3000
vp run build   # writes the static site to out/
vp run preview # serves out/ with wrangler, as Cloudflare will
```

`vp run dev` has no Worker, so the download buttons answer 404 there. Try them with `vp run preview`.

Cloudflare serves `out/` as Workers static assets (`wrangler.jsonc`) at `inset-shelf.com`, a custom domain in the `inset-shelf` Cloudflare account. A small Worker script, `worker/index.ts`, runs first only for `/api/feedback` and below (the feedback inbox, see below), `/api/downloads`, `/api/update-count`, `/api/snow-leopard` and below (the admin dashboard, see below) and `/download/*` (the download redirects, see below); every other address is a static file. Workers Builds installs only this app and `@inset/ui`, so it never fetches the desktop app's Electron or native modules:

- Root directory: `apps/web`
- Build variables: `SKIP_DEPENDENCY_INSTALL=1`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY=<Turnstile site key>`
- Build command: `pnpm install --frozen-lockfile --filter @inset/web... && pnpm run build`
- Deploy command: `pnpm run deploy` (applies `migrations/` to D1, then `wrangler deploy`). The build token needs **D1: Edit** besides Workers.
- Build watch paths, if set: `apps/web/**`, `packages/ui/**`, `apps/desktop/src/main/changelog.ts`, `apps/desktop/src/shared/release-notes.ts`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`

App versions released before the move to `inset-shelf.com` open `inset-shelf.levexis.workers.dev` for Help and Send Feedback…. That address belongs to the old personal Cloudflare account, where `worker/legacy-redirect.ts` answers it with a redirect to the same path on `inset-shelf.com`. Keep it running. To change it, log in to that account and run `npx wrangler deploy --config legacy-redirect.jsonc` here.

The app windows on the page are drawn in HTML with the renderer's own classes and light theme (`components/app-ui.tsx`); compare them with `vp run screens` in `apps/desktop`. `components/react-bits/` holds the free [React Bits](https://reactbits.dev) components the page uses (Grainient, ScrollReveal, LogoLoop), installed from its shadcn registry. Their license is in `components/react-bits/LICENSE.txt`, and the site serves it at `/third-party-notices.txt`.

## Downloads

The site never links to the release host directly. Every download button and docs link goes to `/download/:target`, and `worker/download.ts` answers with a `302` to the file in the latest stable release:

| Target | File |
| --- | --- |
| `mac-arm64`, `mac-x64` | the disk image (`Inset-Shelf-mac-<arch>.dmg`) |
| `mac-arm64-zip`, `mac-x64-zip` | the app in a zip (`inset-shelf-<version>-mac-<arch>.zip`) |
| `win-x64` | the installer (`Inset-Shelf-win-x64.exe`) |
| `win-x64-zip`, `win-arm64-zip` | the portable zip (`inset-shelf-<version>-win-<arch>.zip`) |
| `checksums` | `SHA256SUMS.txt` |

The zips carry the version in their name, so for them the Worker reads the latest tag from the `releases/latest` redirect first. If that fails, it sends the visitor to the latest release page. Any other target is a `404`.

### Download and update counts

Counting is anonymous and stays in D1 (`migrations/0003`, `0004`): no IP address, user agent, cookie or identifier.

- A `GET` on `/download/:target` adds one to `download_counts` (day, version, OS, arch, installer or zip). `HEAD` requests are redirected but not counted.
- When an update the user chose has finished downloading, the app posts `{ from, to, channel, os, arch }` to `POST /api/update-count` (`worker/update-stats.ts`, `apps/desktop/src/main/update-count.ts`), which adds one to `update_counts`. Anything else in the body is rejected with a `400`. Update checks are not counted.
- A daily cron stores GitHub's own `download_count` per asset in `release_asset_snapshots`; that total also includes updates and direct links. An optional `GITHUB_TOKEN` secret (no scopes) raises the rate limit of that call.
- `GET /api/downloads?days=30` (Bearer `FEEDBACK_INBOX_TOKEN`) returns `clicks`, `updates` and `github`; add `format=csv` and `source=updates|github` for a table.

## Feedback inbox

The app's **Send Feedback…** opens `/feedback` with the version, OS and channel in the address. The page (`app/feedback`, `components/feedback-form.tsx`) checks the visitor with Cloudflare Turnstile and posts to `/api/feedback`, which `worker/feedback.ts` stores in the D1 database `FEEDBACK_DB` (`migrations/`). Entries are kept for good; triage records what it did with each one.

| Route | Who | What |
| --- | --- | --- |
| `POST /api/feedback` | the page, with a Turnstile token | `{ face?, notes?: [{ text, code? }], version?, os?, channel?, turnstile }` → `201 { submissionId }`; one entry per note, sharing the `submission_id` and face (a face alone is one entry with no text) |
| `GET /api/feedback?after=<seq>&status=<status>&limit=<n>` | triage, `Authorization: Bearer $FEEDBACK_INBOX_TOKEN` | entries oldest first, at most 500, and `next` to page on |
| `POST /api/feedback/triage` | triage, same token | `{ entries: [{ id, status, theme?, issue? }] }`; status is `new`, `digested`, `linked`, `ignored` or `noise` |

Secrets (`wrangler secret put`): `TURNSTILE_SECRET_KEY`, `FEEDBACK_INBOX_TOKEN`. The triage that reads the inbox runs in a separate private repository, because this one and its Actions logs are public; its workflows and prompt are in `feedback-triage/`.

To try the routes locally, after `vp run build`:

```sh
npx wrangler d1 migrations apply FEEDBACK_DB --local
npx wrangler dev --var TURNSTILE_SECRET_KEY:1x0000000000000000000000000000000AA --var FEEDBACK_INBOX_TOKEN:$(openssl rand -hex 32)
```

`1x0000000000000000000000000000000AA` is Turnstile's test secret that always passes, and `vp run dev` uses its matching test site key.

## Admin dashboard

A private, read-only page at `/snow-leopard` (`app/snow-leopard`, `components/snow-leopard/`) with the numbers on one screen, for 7, 30 or 90 days:

- tiles and charts: download clicks per day by OS, finished updates per day by channel, feedback per week by face (a face counts once per Send);
- a table of the feedback in the period, each row with its linked issue's live state and the pull requests that close it.

| Route | What |
| --- | --- |
| `/snow-leopard` | the page (a static file; it holds no data) |
| `GET /api/snow-leopard/stats?days=7\|30\|90` | the series and totals behind the tiles and charts, zeros filled in for quiet days |
| `GET /api/snow-leopard/feedback?days=7\|30\|90` | the feedback rows (at most 500, newest first) and `issues`, one GitHub GraphQL call for all linked issues |

D1 keeps only the issue number of a feedback row (`linked_issue`). The issue's state and its pull requests are fetched from GitHub every time the page opens, so nothing from GitHub is copied into D1. If `GITHUB_TOKEN` is missing or GitHub fails, the rows still load and the PR column says "couldn't load". The data shaping lives in `lib/dashboard.ts` and `lib/dashboard-view.ts`, the endpoints in `worker/snow-leopard.ts`.

**Access control.** The Worker answers `/api/snow-leopard/*` only with a valid Cloudflare Access token (`worker/access.ts` checks the signature, `aud`, issuer and expiry of the `Cf-Access-Jwt-Assertion` header) and refuses everything with `503` while the two settings below are missing. The name `snow-leopard` only keeps the address out of casual reach; it is not a security measure.

One-time setup:

1. In Cloudflare, open **Zero Trust → Access → Applications** and add a **self-hosted** application with two public hostnames/paths, `inset-shelf.com/snow-leopard` and `inset-shelf.com/api/snow-leopard`, and an **Allow** policy for your own email addresses.
2. Copy the application's **Application Audience (AUD) tag** and your **team domain** (`<team>.cloudflareaccess.com`) into the Worker as `ACCESS_AUD` and `ACCESS_TEAM_DOMAIN` (Workers & Pages → `inset-shelf` → Settings → Variables and Secrets). Don't commit them.
3. Make sure `GITHUB_TOKEN` exists: a fine-grained token with read-only **Issues** and **Pull requests** on `inset-shelf/inset-shelf` (needed once the repository is private; while it is public, any token works).

Locally, `vp run preview` has no Access in front of it, so the API answers `503`.
