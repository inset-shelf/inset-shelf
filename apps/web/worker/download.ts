// /download/:target answers with a redirect to the newest stable build, so the
// site's buttons and docs link to inset-shelf.com instead of the release host.
// The installers and SHA256SUMS.txt keep the same name in every release; the
// zips carry the version, so for them the Worker first asks which tag
// is the latest. #198 adds download counting here.
const RELEASES = "https://github.com/inset-shelf/inset-shelf/releases";

const FIXED = new Map<string, string>([
  ["mac-arm64", "Inset-Shelf-mac-arm64.dmg"],
  ["mac-x64", "Inset-Shelf-mac-x64.dmg"],
  ["win-x64", "Inset-Shelf-win-x64.exe"],
  ["checksums", "SHA256SUMS.txt"],
]);

const ZIPS = new Set([
  "mac-arm64-zip",
  "mac-x64-zip",
  "win-x64-zip",
  "win-arm64-zip",
]);

const PREFIX = "/download/";

export interface DownloadDeps {
  /** The tag of the latest stable release, such as `v0.5.1`, or null if it can't be told. */
  readonly latestTag: () => Promise<string | null>;
}

// releases/latest answers with a redirect to releases/tag/<tag>. Unlike the
// REST API it has no per-IP rate limit for unauthenticated callers.
export const latestTagFromGitHub: DownloadDeps["latestTag"] = async () => {
  let reply: Response;

  try {
    reply = await fetch(`${RELEASES}/latest`, { redirect: "manual" });
  } catch {
    // A DNS failure, reset or timeout: the caller falls back to the release page.
    return null;
  }

  const tag = /\/releases\/tag\/(?<tag>[^/?#]+)$/u.exec(
    reply.headers.get("Location") ?? ""
  )?.groups?.tag;

  return tag === undefined ? null : decodeURIComponent(tag);
};

const redirect = (location: string): Response =>
  new Response(null, {
    headers: { "Cache-Control": "no-store", Location: location },
    status: 302,
  });

const notFound = (): Response =>
  new Response("Not found", {
    headers: { "Cache-Control": "no-store" },
    status: 404,
  });

/** Answers /download/:target, or returns null for every other address. */
export const handleDownload = async (
  request: Request,
  deps: DownloadDeps
): Promise<Response | null> => {
  const { pathname } = new URL(request.url);

  if (!pathname.startsWith(PREFIX)) {
    return null;
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", {
      headers: { Allow: "GET, HEAD" },
      status: 405,
    });
  }

  const target = pathname.slice(PREFIX.length).replace(/\/$/u, "");
  const fixed = FIXED.get(target);

  if (fixed !== undefined) {
    return redirect(`${RELEASES}/latest/download/${fixed}`);
  }

  if (!ZIPS.has(target)) {
    return notFound();
  }

  const tag = await deps.latestTag();

  if (tag === null || tag === "") {
    // Still gets the visitor to the zips, one click further.
    return redirect(`${RELEASES}/latest`);
  }

  const version = tag.replace(/^v/u, "");
  const arch = target.replace(/-zip$/u, "");

  return redirect(
    `${RELEASES}/download/${encodeURIComponent(tag)}/inset-shelf-${version}-${arch}.zip`
  );
};
