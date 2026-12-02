import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
let ip = "203.0.113.10";
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => new Headers({ host: "localhost:3000", "x-real-ip": ip }),
}));

import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { assertSameOrigin } from "@/lib/api";
import { hashPassword } from "@/lib/password";
import { login } from "@/server/accounts";
import { requestPasswordReset } from "@/server/auth-tokens";
import { resetDb } from "./helpers";

async function expectCode(p: Promise<unknown>, code: string) {
  await expect(p).rejects.toSatisfy((e: unknown) => e instanceof AppError && e.code === code);
}

const env = process.env as Record<string, string | undefined>;

describe("protections anti-attaque", () => {
  beforeEach(async () => {
    await resetDb();
    jar.clear();
    env.RATE_LIMIT_DISABLED = "false";
    ip = `203.0.113.${Math.floor(Math.random() * 200) + 1}`;
  });
  afterAll(() => {
    env.RATE_LIMIT_DISABLED = "true";
  });

  it("bloque la force brute sur un compte après 8 mauvais mots de passe, même avec le bon", async () => {
    await prisma.user.create({ data: { email: "cible@test.local", username: "cible", name: "Cible", passwordHash: await hashPassword("bonmotdepasse") } });
    for (let i = 0; i < 8; i++) {
      ip = `198.51.100.${i + 1}`; // attaque répartie sur plusieurs adresses
      await expectCode(login({ email: "cible@test.local", password: `faux-${i}` }), "UNAUTHENTICATED");
    }
    await expectCode(login({ email: "cible@test.local", password: "bonmotdepasse" }), "RATE_LIMITED");
    const logged = await prisma.auditEvent.count({ where: { action: "security.login_failed" } });
    expect(logged).toBe(8);
  });

  it("bloque une adresse IP qui essaie beaucoup de comptes", async () => {
    for (let i = 0; i < 20; i++) await expectCode(login({ email: `x${i}@test.local`, password: "nimporte" }), "UNAUTHENTICATED");
    await expectCode(login({ email: "autre@test.local", password: "nimporte" }), "RATE_LIMITED");
  });

  it("un profil fictif ne peut pas se connecter par mot de passe hors mode démo", async () => {
    await prisma.user.create({ data: { email: "olivia@demo.momento.app", username: "olivia", name: "Olivia", isDemo: true, passwordHash: await hashPassword("momento-demo") } });
    await expectCode(login({ email: "olivia@demo.momento.app", password: "momento-demo" }), "UNAUTHENTICATED");
    expect(jar.size).toBe(0);
  });

  it("limite les demandes de mot de passe oublié par adresse IP", async () => {
    for (let i = 0; i < 6; i++) await requestPasswordReset({ email: `inconnu${i}@test.local` });
    await expectCode(requestPasswordReset({ email: "encore@test.local" }), "RATE_LIMITED");
  });

  it("refuse une requête venue d'un autre site (CSRF)", () => {
    const req = (h: Record<string, string>) => new Request("https://upclose.world/api/x", { method: "POST", headers: { host: "upclose.world", ...h } });
    expect(() => assertSameOrigin(req({ origin: "https://evil.example" }))).toThrow(AppError);
    expect(() => assertSameOrigin(req({ "sec-fetch-site": "cross-site" }))).toThrow(AppError);
    expect(() => assertSameOrigin(req({ origin: "https://upclose.world" }))).not.toThrow();
    expect(() => assertSameOrigin(req({}))).not.toThrow();
  });
});
