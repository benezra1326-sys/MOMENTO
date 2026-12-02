import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: () => undefined, delete: () => undefined }),
  headers: async () => new Headers(),
}));

import { prisma } from "@/lib/db";
import { setAdultSpace, signup } from "@/server/accounts";
import { makeUser, resetDb } from "./helpers";

describe("Moments 18+ affichés par défaut", () => {
  beforeEach(async () => resetDb());
  afterAll(async () => prisma.$disconnect());

  it("un nouveau compte les voit", async () => {
    await signup({ name: "Nina", username: "nina_18", email: "nina@test.local", password: "motdepasse-solide", city: "Paris", acceptAge: true });
    const u = await prisma.user.findUniqueOrThrow({ where: { username: "nina_18" } });
    expect(u.showAdult).toBe(true);
  });

  it("date de naissance connue : pas de confirmation d'âge, seulement les règles", async () => {
    const v = await makeUser("Age");
    await prisma.user.update({ where: { id: v.id }, data: { birthDate: new Date("1990-05-01T00:00:00Z") } });
    await expect(setAdultSpace(v, { enable: true })).rejects.toThrow(/règles/);
    expect(await setAdultSpace(v, { enable: true, acceptRules: true })).toEqual({ showAdult: true });
    expect(await setAdultSpace(v, { enable: false })).toEqual({ showAdult: false });
  });

  it("date de naissance inconnue : la confirmation d'âge reste demandée", async () => {
    const v = await makeUser("Sans date");
    await expect(setAdultSpace(v, { enable: true, acceptRules: true })).rejects.toThrow(/18 ans/);
    expect(await setAdultSpace(v, { enable: true, acceptRules: true, confirm18: true })).toEqual({ showAdult: true });
  });
});
