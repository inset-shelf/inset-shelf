// Cloudflare Access in front of the admin dashboard. Access signs in the
// visitor and forwards a signed JWT in `Cf-Access-Jwt-Assertion`; the Worker
// checks it again, because the path alone (/api/snow-leopard) protects
// nothing if the Access application is missing or misconfigured. Fails closed.
import { z } from "zod";

export interface AccessEnv {
  /** Your Zero Trust team domain, such as `inset.cloudflareaccess.com`. */
  readonly ACCESS_TEAM_DOMAIN?: string;
  /** The Application Audience (AUD) tag of the Access application. */
  readonly ACCESS_AUD?: string;
}

export interface AccessDeps {
  /** The signing keys published by the team domain; `refresh` skips any cache. */
  readonly fetchKeys: (
    teamDomain: string,
    refresh: boolean
  ) => Promise<readonly Jwk[]>;
  readonly now: () => Date;
}

export type Jwk = JsonWebKey & { readonly kid?: string };

const KEYS_TTL_MS = 5 * 60 * 1000;

const JwkSchema = z.looseObject({
  alg: z.string().optional(),
  e: z.string(),
  kid: z.string(),
  kty: z.literal("RSA"),
  n: z.string(),
});

const CertsSchema = z.object({ keys: z.array(z.looseObject({})) });

const HeaderSchema = z.object({ alg: z.literal("RS256"), kid: z.string() });

const ClaimsSchema = z.object({
  aud: z.union([z.string(), z.array(z.string())]),
  exp: z.number(),
  iss: z.string(),
  nbf: z.number().optional(),
});

const bytesOf = (base64url: string): Uint8Array<ArrayBuffer> => {
  const base64 = base64url.replaceAll("-", "+").replaceAll("_", "/");
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));

  return Uint8Array.from(binary, (char) => char.codePointAt(0) ?? 0);
};

/** Decodes one JWT segment and checks it against `schema`. */
const parseSegment = <T>(schema: z.ZodType<T>, base64url: string): T =>
  schema.parse(JSON.parse(new TextDecoder().decode(bytesOf(base64url))));

/** Reads the team's public keys; entries that aren't usable RSA keys are skipped. */
export const fetchAccessKeys = async (
  teamDomain: string,
  fetchImpl: typeof fetch = fetch
): Promise<readonly Jwk[]> => {
  const reply = await fetchImpl(`https://${teamDomain}/cdn-cgi/access/certs`, {
    signal: AbortSignal.timeout(5000),
  });

  if (!reply.ok) {
    throw new Error(`Access certs answered ${reply.status}`);
  }

  const certs = CertsSchema.parse(await reply.json());

  return certs.keys.flatMap((key) => {
    const parsed = JwkSchema.safeParse(key);

    return parsed.success ? [parsed.data] : [];
  });
};

// Keys kept for a few minutes per Worker instance. An unknown kid refetches
// once, which covers Cloudflare's key rotation without a fetch on every call.
let cache: {
  readonly domain: string;
  readonly keys: readonly Jwk[];
  readonly at: number;
} | null = null;

/** The default key source: `fetchAccessKeys` behind the per-instance cache. */
export const cachedAccessKeys = async (
  teamDomain: string,
  refresh: boolean,
  now: number
): Promise<readonly Jwk[]> => {
  if (
    !refresh &&
    cache !== null &&
    cache.domain === teamDomain &&
    now - cache.at < KEYS_TTL_MS
  ) {
    return cache.keys;
  }

  const keys = await fetchAccessKeys(teamDomain);

  cache = { at: now, domain: teamDomain, keys };

  return keys;
};

const verifySignature = async (key: Jwk, token: string): Promise<boolean> => {
  const [header, payload, signature] = token.split(".");

  if (
    header === undefined ||
    payload === undefined ||
    signature === undefined
  ) {
    return false;
  }

  const imported = await crypto.subtle.importKey(
    "jwk",
    key,
    { hash: "SHA-256", name: "RSASSA-PKCS1-v1_5" },
    false,
    ["verify"]
  );

  return await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    imported,
    bytesOf(signature),
    new TextEncoder().encode(`${header}.${payload}`)
  );
};

/** True when `token` is a valid, unexpired Access JWT for this application. */
export const verifyAccessToken = async (
  token: string,
  config: { readonly teamDomain: string; readonly aud: string },
  deps: AccessDeps
): Promise<boolean> => {
  try {
    const [header, payload] = token.split(".");

    if (header === undefined || payload === undefined) {
      return false;
    }

    const { kid } = parseSegment(HeaderSchema, header);
    const claims = parseSegment(ClaimsSchema, payload);
    const seconds = deps.now().getTime() / 1000;

    const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];

    if (
      claims.iss !== `https://${config.teamDomain}` ||
      !audiences.includes(config.aud) ||
      claims.exp <= seconds ||
      (claims.nbf !== undefined && claims.nbf > seconds)
    ) {
      return false;
    }

    const known = await deps.fetchKeys(config.teamDomain, false);

    // A kid we don't know may be a freshly rotated key: look once more.
    const fresh = known.some((each) => each.kid === kid)
      ? known
      : await deps.fetchKeys(config.teamDomain, true);

    const key = fresh.find((each) => each.kid === kid);

    return key !== undefined && (await verifySignature(key, token));
  } catch {
    return false;
  }
};

const denied = (status: 401 | 503, error: string): Response =>
  Response.json(
    { error },
    { headers: { "Cache-Control": "no-store" }, status }
  );

/**
 * Null when the request carries a valid Access token, otherwise the response to
 * send: 503 when the Worker isn't configured for Access, 401 for a missing or
 * invalid token.
 */
export const requireAccess = async (
  request: Request,
  env: AccessEnv,
  deps: AccessDeps
): Promise<Response | null> => {
  const teamDomain = env.ACCESS_TEAM_DOMAIN?.trim() ?? "";
  const aud = env.ACCESS_AUD?.trim() ?? "";

  if (teamDomain === "" || aud === "") {
    return denied(503, "Access is not configured.");
  }

  const token = request.headers.get("Cf-Access-Jwt-Assertion");

  if (token === null || token === "") {
    return denied(401, "Sign in through Cloudflare Access.");
  }

  return (await verifyAccessToken(token, { aud, teamDomain }, deps))
    ? null
    : denied(401, "Sign in through Cloudflare Access.");
};
