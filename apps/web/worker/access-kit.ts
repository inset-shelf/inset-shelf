// Test helpers: sign Cloudflare Access style tokens with a throwaway RSA key.
import type { Jwk } from "./access";

export type Claims = Readonly<
  Record<string, string | number | readonly string[]>
>;

const base64urlOf = (bytes: Uint8Array): string =>
  btoa(String.fromCodePoint(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");

const textOf = (text: string): string =>
  base64urlOf(new TextEncoder().encode(text));

export const generatePair = async (): Promise<CryptoKeyPair> =>
  await crypto.subtle.generateKey(
    {
      hash: "SHA-256",
      modulusLength: 2048,
      name: "RSASSA-PKCS1-v1_5",
      publicExponent: new Uint8Array([1, 0, 1]),
    },
    true,
    ["sign", "verify"]
  );

/** The public half as the JWKS entry Cloudflare would publish. */
export const publishedKey = async (
  pair: CryptoKeyPair,
  kid: string
): Promise<Jwk> => ({
  ...(await crypto.subtle.exportKey("jwk", pair.publicKey)),
  kid,
});

export const encodeSegment = (value: Claims): string =>
  textOf(JSON.stringify(value));

export const signToken = async (
  key: CryptoKey,
  claims: Claims,
  kid = "key-1"
): Promise<string> => {
  const head = encodeSegment({ alg: "RS256", kid });
  const body = encodeSegment(claims);

  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(`${head}.${body}`)
  );

  return `${head}.${body}.${base64urlOf(new Uint8Array(signature))}`;
};
