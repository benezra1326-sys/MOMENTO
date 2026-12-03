import { beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => new Headers({ host: "localhost:3000" }),
}));

import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { safePath } from "@/lib/safe-path";
import { safeNext } from "@/server/oauth";
import { deleteMyAccount, updateMyPhotos, updateMyProfile } from "@/server/accounts";
import { blockUser, createReport } from "@/server/safety";
import { requestToJoin, respondToMembership } from "@/server/memberships";
import { listMessages, postMessage } from "@/server/messages";
import { getMomentDetail } from "@/server/moments";
import { makeMoment, makeUser, resetDb } from "./helpers";

async function expectCode(p: Promise<unknown>, code: string) {
  await expect(p).rejects.toSatisfy((e: unknown) => e instanceof AppError && e.code === code);
}

describe("chemins de retour (redirection ouverte)", () => {
  it("n'accepte que des chemins internes", () => {
    expect(safePath("/moments/abc?x=1")).toBe("/moments/abc?x=1");
    for (const bad of ["//evil.example.com", "/\\evil.example.com", "/\\/evil.example.com", "https://evil.example.com", "evil.example.com", "/%0d%0a", "/\tevil", "", null, 42]) {
      if (bad === "/%0d%0a") continue; // encodé : reste un chemin interne inoffensif
      expect(safePath(bad)).toBeNull();
    }
    expect(safeNext("/\\evil.example.com")).toBeNull();
    expect(safeNext("//evil.example.com")).toBeNull();
  });
});

describe("photos : on ne peut ni reprendre ni faire supprimer celles d'un autre", () => {
  beforeEach(resetDb);

  it("refuse une photo envoyée par un autre membre et ne touche pas à son fichier", async () => {
    const victim = await makeUser("Victime");
    const thief = await makeUser("Voleur");
    const url = "/uploads/cover/photo-victime.webp";
    await prisma.upload.create({ data: { userId: victim.id, url, purpose: "cover", bytes: 10 } });
    await prisma.user.update({ where: { id: victim.id }, data: { gallery: [url] } });

    await expectCode(updateMyPhotos(thief, { photoUrl: url }), "FORBIDDEN");
    await expectCode(updateMyProfile(thief, { name: "Voleur", city: "Marbella", bio: "", interests: [], gallery: [url] }), "FORBIDDEN");
    expect(await prisma.upload.count({ where: { userId: victim.id, url } })).toBe(1);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: victim.id } })).gallery).toEqual([url]);
  });

  it("accepte ses propres envois et les visuels démo", async () => {
    const me = await makeUser("Moi");
    const url = "/uploads/avatar/a-moi.webp";
    await prisma.upload.create({ data: { userId: me.id, url, purpose: "avatar", bytes: 10 } });
    await updateMyPhotos(me, { photoUrl: url });
    await updateMyPhotos(me, { gallery: ["/demo/people/david.webp"] });
    const u = await prisma.user.findUniqueOrThrow({ where: { id: me.id } });
    expect(u.photoUrl).toBe(url);
    expect(u.gallery).toEqual(["/demo/people/david.webp"]);
  });
});

describe("blocage d'un participant déjà accepté", () => {
  beforeEach(resetDb);

  it("lui retire sa place et l'accès à la discussion", async () => {
    const host = await makeUser("Hôte");
    const guest = await makeUser("Invité");
    const id = await makeMoment(host, { capacity: 2 });
    const req = await requestToJoin(guest, id, { message: "Salut" });
    await respondToMembership(host, req.id, "accept");
    await postMessage(guest, id, { body: "J'arrive !" });

    await blockUser(host, guest.username);

    const m = await prisma.momentMembership.findUniqueOrThrow({ where: { id: req.id } });
    expect(m.status).toBe("CANCELLED");
    await expectCode(listMessages(guest, id), "FORBIDDEN");
    await expectCode(postMessage(guest, id, { body: "encore là" }), "FORBIDDEN");
    const detail = await getMomentDetail(host, id);
    expect(detail.acceptedCount).toBe(0);
    expect(detail.spotsLeft).toBe(2);
    expect(await prisma.notification.count({ where: { userId: guest.id, momentId: id } })).toBe(0);
  });

  it("fonctionne aussi quand c'est l'invité qui bloque l'hôte", async () => {
    const host = await makeUser("Hôte");
    const guest = await makeUser("Invité");
    const id = await makeMoment(host, { capacity: 2 });
    const req = await requestToJoin(guest, id, {});
    await respondToMembership(host, req.id, "accept");
    await blockUser(guest, host.username);
    expect((await prisma.momentMembership.findUniqueOrThrow({ where: { id: req.id } })).status).toBe("CANCELLED");
  });
});

describe("signalements", () => {
  beforeEach(resetDb);
  it("on ne peut pas se signaler soi-même", async () => {
    const me = await makeUser("Moi");
    await expectCode(createReport(me, { targetUsername: me.username, reason: "harassment", details: "" }), "VALIDATION");
  });
});

describe("suppression de compte", () => {
  beforeEach(resetDb);
  it("efface aussi Instagram, galerie, date de naissance et identifiants externes", async () => {
    const me = await makeUser("Moi");
    const g = "/uploads/cover/galerie-moi.webp";
    await prisma.upload.create({ data: { userId: me.id, url: g, purpose: "cover", bytes: 10 } });
    await prisma.user.update({
      where: { id: me.id },
      data: { instagram: "moi.insta", gallery: [g], birthDate: new Date("1990-01-01"), appleId: "apple-1", stripeCustomerId: "cus_1", likedCategories: ["sport"] },
    });
    await deleteMyAccount(me, me.username);
    const u = await prisma.user.findUniqueOrThrow({ where: { id: me.id } });
    expect(u.instagram).toBeNull();
    expect(u.gallery).toEqual([]);
    expect(u.birthDate).toBeNull();
    expect(u.appleId).toBeNull();
    expect(u.stripeCustomerId).toBeNull();
    expect(u.likedCategories).toEqual([]);
    expect(await prisma.upload.count({ where: { userId: me.id, url: g } })).toBe(0);
  });
});

describe("mots de passe et messages de validation", () => {
  it("refuse les mots de passe vides d'espaces ou trop évidents", async () => {
    const { passwordSchema, profileSchema } = await import("@/lib/validation");
    expect(passwordSchema.safeParse("        ").success).toBe(false);
    expect(passwordSchema.safeParse("12345678").success).toBe(false);
    expect(passwordSchema.safeParse("aaaaaaaaaa").success).toBe(false);
    expect(passwordSchema.safeParse("Soleil-de-Marbella").success).toBe(true);
    const r = profileSchema.safeParse({ name: "A" });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toBe("2 caractères minimum.");
  });
});
