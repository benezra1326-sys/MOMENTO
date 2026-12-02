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
import { resetDb } from "./helpers";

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
});
