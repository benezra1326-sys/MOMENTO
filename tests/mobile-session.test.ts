import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// Les apps natives n'ont pas le cookie du site : elles envoient X-Upclose-Client et Authorization.
const jar = new Map<string, string>();
let requestHeaders = new Headers();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => requestHeaders,
}));

import { prisma } from "@/lib/db";
import { getViewer } from "@/lib/auth";
import { login, logout, signup } from "@/server/accounts";
import { makeUser, resetDb } from "./helpers";
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { createHandoff, exchangeHandoff, appUrl, safeAppRedirect } from "@/server/mobile-auth";
import { verifyAppleToken } from "@/server/apple";

const account = { name: "Ana", username: "ana_app", email: "ana@app.test", password: "motdepasse-solide", city: "Marbella", acceptAge: true as const };

describe("session des apps natives", () => {
  beforeEach(async () => {
    await resetDb();
    jar.clear();
    requestHeaders = new Headers();
  });
  afterAll(async () => prisma.$disconnect());

  it("le site ne reçoit jamais le jeton dans la réponse", async () => {
    const out = await signup(account);
    expect(out).not.toHaveProperty("sessionToken");
    jar.clear();
    expect(await login({ email: account.email, password: account.password })).not.toHaveProperty("sessionToken");
  });

  it("l'app reçoit un jeton qui ouvre la session en Authorization: Bearer, et la déconnexion le révoque", async () => {
    await signup(account);
    jar.clear();
    requestHeaders = new Headers({ "x-upclose-client": "mobile" });
    const out = await login({ email: account.email, password: account.password });
    expect(out.sessionToken).toMatch(/^[A-Za-z0-9_-]{40,}$/);

    jar.clear();
    requestHeaders = new Headers({ authorization: `Bearer ${out.sessionToken}` });
    expect((await getViewer())?.username).toBe("ana_app");

    await logout();
    expect(await getViewer()).toBeNull();
  });

  it("un jeton inconnu ne donne aucune session", async () => {
    requestHeaders = new Headers({ authorization: "Bearer " + "x".repeat(43) });
    expect(await getViewer()).toBeNull();
  });

  it("connexion Google/Facebook depuis l'app : code à usage unique lié au verifier PKCE", async () => {
    const user = await makeUser("Gil");
    const verifier = randomBytes(32).toString("base64url");
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const code = await createHandoff(user.id, challenge);

    // Le code seul ne vaut pas session.
    requestHeaders = new Headers({ authorization: `Bearer ${code}` });
    expect(await getViewer()).toBeNull();

    requestHeaders = new Headers({ "x-upclose-client": "mobile" });
    await expect(exchangeHandoff({ code, verifier: randomBytes(32).toString("base64url") })).rejects.toThrow();
    const out = await exchangeHandoff({ code, verifier });
    expect(out.sessionToken).toBeTruthy();
    // Usage unique.
    await expect(exchangeHandoff({ code, verifier })).rejects.toThrow();

    jar.clear();
    requestHeaders = new Headers({ authorization: `Bearer ${out.sessionToken}` });
    expect((await getViewer())?.id).toBe(user.id);
  });

  it("n'accepte comme retour que les adresses de l'app", () => {
    expect(safeAppRedirect("upclose://auth")).toBe("upclose://auth");
    expect(safeAppRedirect("exp://u.expo.dev/x?channel-name=preview/--/auth")).toBeTruthy();
    expect(safeAppRedirect("https://evil.example/")).toBeNull();
    expect(safeAppRedirect("javascript:alert(1)")).toBeNull();
    expect(appUrl("exp://h/x?a=1", { code: "c" })).toBe("exp://h/x?a=1&code=c");
    expect(appUrl("upclose://auth", { code: "c" })).toBe("upclose://auth?code=c");
  });

  it("vérifie la signature, l'audience, l'expiration et le nonce du jeton Apple", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k1" };
    const keys = async () => [jwk];
    const nonce = randomBytes(16).toString("hex");
    const make = (claims: Record<string, unknown>, key = privateKey) => {
      const h = Buffer.from(JSON.stringify({ alg: "RS256", kid: "k1" })).toString("base64url");
      const p = Buffer.from(JSON.stringify(claims)).toString("base64url");
      return `${h}.${p}.${sign("RSA-SHA256", Buffer.from(`${h}.${p}`), key).toString("base64url")}`;
    };
    const good = {
      iss: "https://appleid.apple.com",
      aud: "world.upclose.app",
      sub: "001.apple",
      email: "x@privaterelay.appleid.com",
      email_verified: "true",
      exp: Math.floor(Date.now() / 1000) + 600,
      nonce: createHash("sha256").update(nonce).digest("hex"),
    };
    expect((await verifyAppleToken(make(good), nonce, keys)).sub).toBe("001.apple");
    await expect(verifyAppleToken(make(good), "autre-nonce-xxxxxxxx", keys)).rejects.toThrow();
    await expect(verifyAppleToken(make({ ...good, aud: "com.autre.app" }), nonce, keys)).rejects.toThrow();
    await expect(verifyAppleToken(make({ ...good, exp: 1 }), nonce, keys)).rejects.toThrow();
    const other = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
    await expect(verifyAppleToken(make(good, other), nonce, keys)).rejects.toThrow();
  });
});
