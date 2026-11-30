# Security policy

## Report a vulnerability

Please report security problems privately, not in a public issue. Use GitHub's [private vulnerability report form](https://github.com/levinbaenninger/inset-shelf/security/advisories/new). Include the affected version or commit, the platform, the behavior you observed, and what data or permissions could be affected. Use a small example with dummy clipboard contents, window titles, and files.

Keep the details in the private report while maintainers investigate. You can expect a first reply within a week. There is no bug bounty. For crashes and feature requests without a security impact, use the [issue tracker](https://github.com/levinbaenninger/inset-shelf/issues/new/choose).

## Supported versions

Only the latest [release](https://github.com/levinbaenninger/inset-shelf/releases/latest) receives fixes. Older versions are not patched.

## What the app can access

The [privacy page](https://inset-shelf.levexis.workers.dev/privacy) lists every permission the app asks for and why, what it sends over the network, and how it stores your items.

## Verify a download

Releases are built and published by GitHub Actions, only from `v*` tags. Every release carries `SHA256SUMS.txt`, with the SHA-256 of every file attached to it.

```sh
# in the folder with the download and SHA256SUMS.txt
shasum -a 256 -c --ignore-missing SHA256SUMS.txt   # macOS
sha256sum -c --ignore-missing SHA256SUMS.txt       # Linux
```

On Windows, compare `Get-FileHash <file> -Algorithm SHA256` with the matching line.

The macOS builds are signed with a self-signed certificate and are not notarized, and the Windows builds are not code-signed, so both systems warn on first launch. If your organisation requires a trusted signature, distribute the app through your own MDM or build it from source.
