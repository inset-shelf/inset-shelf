import { beforeAll, describe, expect, it } from "vite-plus/test";

import type { AccessDeps, Jwk } from "./access";
import { requireAccess, verifyAccessToken } from "./access";
import type { Claims } from "./access-kit";
import {
  encodeSegment,
  generatePair,
  publishedKey,
  signToken,
} from "./access-kit";

const TEAM = "team.cloudflareaccess.com";
const AUD = "a".repeat(64);
const NOW = new Date("2026-12-16T10:00:00Z");
const SECONDS = NOW.getTime() / 1000;

const good: Claims = {
  aud: [AUD],
  exp: SECONDS + 600,
  iss: `https://${TEAM}`,
};

const config = { aud: AUD, teamDomain: TEAM };
const env = { ACCESS_AUD: AUD, ACCESS_TEAM_DOMAIN: TEAM };

interface Settings {
  readonly ACCESS_AUD?: string;
  readonly ACCESS_TEAM_DOMAIN?: string;
}

const depsWith = (
  keys: () => readonly Jwk[]
): AccessDeps & { readonly calls: boolean[] } => {
  const calls: boolean[] = [];

  return {
    calls,
    fetchKeys: async (_domain, refresh) => {
      calls.push(refresh);

      return await Promise.resolve(keys());
    },
    now: () => NOW,
  };
};

describe("Cloudflare Access token", () => {
  let pair: CryptoKeyPair;
  let other: CryptoKeyPair;
  let jwk: Jwk;

  beforeAll(async () => {
    pair = await generatePair();
    other = await generatePair();
    jwk = await publishedKey(pair, "key-1");
  });

  const deps = (): ReturnType<typeof depsWith> => depsWith(() => [jwk]);

  const ask = async (
    headers: Record<string, string>,
    use: Settings = env
  ): Promise<Response | null> =>
    await requireAccess(
      new Request("https://inset-shelf.com/api/snow-leopard/stats", {
        headers,
      }),
      use,
      deps()
    );

  describe(verifyAccessToken, () => {
    it("accepts a valid token", async () => {
      const token = await signToken(pair.privateKey, good);

      await expect(
        verifyAccessToken(token, config, deps())
      ).resolves.toBeTruthy();
    });

    it("accepts an aud given as a string", async () => {
      const token = await signToken(pair.privateKey, { ...good, aud: AUD });

      await expect(
        verifyAccessToken(token, config, deps())
      ).resolves.toBeTruthy();
    });

    it("accepts a token whose nbf has passed", async () => {
      const token = await signToken(pair.privateKey, {
        ...good,
        nbf: SECONDS - 60,
      });

      await expect(
        verifyAccessToken(token, config, deps())
      ).resolves.toBeTruthy();
    });

    it.each([
      ["the wrong aud", { aud: ["b".repeat(64)] }],
      ["the wrong issuer", { iss: "https://evil.cloudflareaccess.com" }],
      ["an expired token", { exp: SECONDS - 1 }],
      ["a token that is not valid yet", { nbf: SECONDS + 60 }],
    ])("rejects %s", async (_name, change) => {
      const token = await signToken(pair.privateKey, { ...good, ...change });

      await expect(
        verifyAccessToken(token, config, deps())
      ).resolves.toBeFalsy();
    });

    it("rejects a signature made with another key", async () => {
      const token = await signToken(other.privateKey, good);

      await expect(
        verifyAccessToken(token, config, deps())
      ).resolves.toBeFalsy();
    });

    it("rejects a token whose payload was changed after signing", async () => {
      const signed = await signToken(pair.privateKey, good);
      const [head, , signature] = signed.split(".");

      const body = encodeSegment({ ...good, exp: 9e9 });

      await expect(
        verifyAccessToken(`${head}.${body}.${signature}`, config, deps())
      ).resolves.toBeFalsy();
    });

    it("looks the keys up again once for an unknown kid, then gives up", async () => {
      const token = await signToken(pair.privateKey, good, "rotated");
      const keys = deps();

      await expect(verifyAccessToken(token, config, keys)).resolves.toBeFalsy();
      expect(keys.calls).toStrictEqual([false, true]);
    });

    it("finds a rotated key on the second look", async () => {
      const token = await signToken(pair.privateKey, good, "rotated");
      const rotated = { ...jwk, kid: "rotated" };
      let round = 0;

      const keys = depsWith(() => {
        round += 1;

        return round === 1 ? [] : [rotated];
      });

      await expect(
        verifyAccessToken(token, config, keys)
      ).resolves.toBeTruthy();
    });

    it.each(["", "abc", "a.b.c", "a.b"])(
      "rejects the garbage %j",
      async (text) => {
        await expect(
          verifyAccessToken(text, config, deps())
        ).resolves.toBeFalsy();
      }
    );

    it("rejects an unsigned token that claims alg none", async () => {
      const head = encodeSegment({ alg: "none", kid: "key-1" });
      const body = encodeSegment(good);

      await expect(
        verifyAccessToken(`${head}.${body}.`, config, deps())
      ).resolves.toBeFalsy();
    });

    it("rejects when the keys can't be fetched", async () => {
      const token = await signToken(pair.privateKey, good);

      const offline: AccessDeps = {
        fetchKeys: async () => await Promise.reject(new Error("offline")),
        now: () => NOW,
      };

      await expect(
        verifyAccessToken(token, config, offline)
      ).resolves.toBeFalsy();
    });
  });

  describe(requireAccess, () => {
    it("lets a valid token through", async () => {
      const token = await signToken(pair.privateKey, good);

      await expect(
        ask({ "Cf-Access-Jwt-Assertion": token })
      ).resolves.toBeNull();
    });

    it("answers 401 without a token, uncached", async () => {
      const reply = await ask({});

      expect(reply?.status).toBe(401);
      expect(reply?.headers.get("Cache-Control")).toBe("no-store");
    });

    it("answers 401 for a bad token", async () => {
      const token = await signToken(other.privateKey, good);
      const reply = await ask({ "Cf-Access-Jwt-Assertion": token });

      expect(reply?.status).toBe(401);
    });

    it.each([
      ["no team domain", { ACCESS_AUD: AUD }],
      ["no aud", { ACCESS_TEAM_DOMAIN: TEAM }],
      ["blank settings", { ACCESS_AUD: " ", ACCESS_TEAM_DOMAIN: "" }],
      ["nothing", {}],
    ])("answers 503 with %s, even with a valid token", async (_name, use) => {
      const token = await signToken(pair.privateKey, good);
      const reply = await ask({ "Cf-Access-Jwt-Assertion": token }, use);

      expect(reply?.status).toBe(503);
      expect(reply?.headers.get("Cache-Control")).toBe("no-store");
    });
  });
});
