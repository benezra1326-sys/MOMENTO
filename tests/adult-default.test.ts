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

describe("Qui voit les Moments 18+", () => {
  beforeEach(async () => resetDb());
  afterAll(async () => prisma.$disconnect());

  it("adulte par défaut : visible sans autre confirmation", async () => {
    const { canSeeAdult } = await import("@/server/moments");
    expect(canSeeAdult({ showAdult: true, birthDate: null })).toBe(true);
    expect(canSeeAdult({ showAdult: true, birthDate: new Date("1995-01-01T00:00:00Z") })).toBe(true);
    expect(canSeeAdult({ showAdult: false, birthDate: null })).toBe(false);
    expect(canSeeAdult(null)).toBe(false);
  });

  it("jamais pour un mineur, même si le réglage est activé", async () => {
    const { canSeeAdult } = await import("@/server/moments");
    const sixteen = new Date();
    sixteen.setUTCFullYear(sixteen.getUTCFullYear() - 16);
    expect(canSeeAdult({ showAdult: true, birthDate: sixteen })).toBe(false);
  });

  it("une date de naissance de mineur refusée à la vérification est gardée et bloque le 18+", async () => {
    const { startVerification } = await import("@/server/verification");
    const v = await makeUser("Mineur");
    await prisma.user.update({ where: { id: v.id }, data: { photoUrl: "/demo/people/david.webp", showAdult: true, photoVerifiedAt: null } });
    const y = new Date().getUTCFullYear() - 16;
    await expect(startVerification(v, { birthDate: `${y}-01-15` })).rejects.toThrow(/18 ans/);
    const u = await prisma.user.findUniqueOrThrow({ where: { id: v.id } });
    expect(u.birthDate).not.toBeNull();
    expect(u.showAdult).toBe(false);
    await expect(setAdultSpace(v, { enable: true, acceptRules: true, confirm18: true })).rejects.toThrow(/18 ans/);
    // Une autre date ne remplace pas la première.
    await expect(startVerification(v, { birthDate: "1990-01-01" })).rejects.toThrow(/18 ans/);
  });
});
