import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { requestToJoin, respondToMembership } from "@/server/memberships";
import { blockUser } from "@/server/safety";
import { whenRange } from "@/server/moments";
import { acceptSafetyShare, addCloseFriend, closeFriendsOverview, createSafetyShare, getSafetyShare, removeCloseFriend } from "@/server/proches";
import { makeMoment, makeUser, resetDb } from "./helpers";

async function expectCode(p: Promise<unknown>, code: string) {
  await expect(p).rejects.toSatisfy((e: unknown) => e instanceof AppError && e.code === code);
}

const tokenOf = (path: string) => path.split("/").pop()!;

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe("Prévenir un proche", () => {
  it("un participant confirmé crée un lien lisible sans compte, avec l'adresse et l'heure", async () => {
    const host = await makeUser("Hôte");
    const guest = await makeUser("Invitée");
    const id = await makeMoment(host, { capacity: 3 });
    const req = await requestToJoin(guest, id, { message: "Salut" });
    await respondToMembership(host, req.id, "accept");

    const { path } = await createSafetyShare(guest, { momentId: id, extraHours: 1 });
    expect(path).toMatch(/^\/proche\/[A-Za-z0-9_-]{20,}$/);
    const view = await getSafetyShare(tokenOf(path), null);
    expect(view?.owner.id).toBe(guest.id);
    expect(view?.moment.address).toBe("Calle Secreta 1");
    expect(view?.moment.host.id).toBe(host.id);
    // Le jeton n'est jamais stocké en clair.
    const row = await prisma.safetyShare.findFirstOrThrow();
    expect(row.tokenHash).not.toContain(tokenOf(path));
  });

  it("refuse une personne qui n'est pas dans le cercle du Moment", async () => {
    const host = await makeUser();
    const stranger = await makeUser();
    const id = await makeMoment(host);
    await expectCode(createSafetyShare(stranger, { momentId: id }), "FORBIDDEN");
    // L'hôte, lui, peut.
    await expect(createSafetyShare(host, { momentId: id })).resolves.toBeTruthy();
  });

  it("un lien expiré ou inconnu ne montre rien", async () => {
    const host = await makeUser();
    const id = await makeMoment(host);
    const { path } = await createSafetyShare(host, { momentId: id });
    await prisma.safetyShare.updateMany({ data: { untilAt: new Date(Date.now() - 13 * 3600_000) } });
    expect(await getSafetyShare(tokenOf(path), null)).toBeNull();
    expect(await getSafetyShare("inconnu-inconnu-inconnu", null)).toBeNull();
  });

  it("le proche qui ouvre le lien peut suivre les Moments, une seule personne par lien", async () => {
    const host = await makeUser("Léa");
    const mum = await makeUser("Maman");
    const other = await makeUser("Autre");
    const id = await makeMoment(host);
    const { path } = await createSafetyShare(host, { momentId: id });
    await acceptSafetyShare(mum, { token: tokenOf(path) });
    expect((await getSafetyShare(tokenOf(path), mum))?.following).toBe(true);
    await expectCode(acceptSafetyShare(other, { token: tokenOf(path) }), "FORBIDDEN");
    await expectCode(acceptSafetyShare(host, { token: tokenOf(path) }), "VALIDATION");

    const overview = await closeFriendsOverview(mum);
    expect(overview.following.map((p) => p.id)).toEqual([host.id]);
    expect(overview.moments.map((x) => x.moment.id)).toEqual([id]);
  });
});

describe("Mes proches", () => {
  it("montre les Moments publics de mes proches, jamais les 18+ ni les Moments sur invitation", async () => {
    const lea = await makeUser("Léa", { adult: true });
    const me = await makeUser("Moi", { adult: true });
    await addCloseFriend(lea, { username: `@${me.username}` });
    const visible = await makeMoment(lea, { title: "Café" });
    await makeMoment(lea, { title: "Invitation", visibility: "INVITE_ONLY" });
    await prisma.moment.update({ where: { id: await makeMoment(lea, { title: "Soirée 18+" }) }, data: { isAdult: true } });
    const o = await closeFriendsOverview(me);
    expect(o.moments.map((x) => x.moment.id)).toEqual([visible]);
    expect(JSON.stringify(o)).not.toContain("Calle Secreta");
  });

  it("je peux retirer un proche, et un proche peut ne plus suivre", async () => {
    const lea = await makeUser();
    const me = await makeUser();
    await addCloseFriend(lea, { username: me.username });
    await removeCloseFriend(me, { username: lea.username, direction: "following" });
    expect((await closeFriendsOverview(me)).following).toHaveLength(0);
    await addCloseFriend(lea, { username: me.username });
    await removeCloseFriend(lea, { username: me.username });
    expect((await closeFriendsOverview(lea)).mine).toHaveLength(0);
  });

  it("un blocage coupe le partage", async () => {
    const lea = await makeUser();
    const me = await makeUser();
    await addCloseFriend(lea, { username: me.username });
    await makeMoment(lea);
    await blockUser(me, lea.username);
    const o = await closeFriendsOverview(me);
    expect(o.following).toHaveLength(0);
    expect(o.moments).toHaveLength(0);
    await expectCode(addCloseFriend(lea, { username: me.username }), "NOT_FOUND");
  });
});

describe("filtres Maintenant et Ce soir", () => {
  it("« maintenant » couvre les 3 h autour de l'heure actuelle, « ce soir » va de 17 h à 4 h", () => {
    const now = new Date("2026-12-10T10:00:00Z"); // 11 h à Madrid
    const n = whenRange("now", now)!;
    expect(n.gte.toISOString()).toBe("2026-12-10T07:00:00.000Z");
    expect(n.lt.toISOString()).toBe("2026-12-10T13:00:00.000Z");
    const s = whenRange("tonight", now)!;
    expect(s.gte.toISOString()).toBe("2026-12-10T16:00:00.000Z"); // 17 h Madrid
    expect(s.lt.toISOString()).toBe("2026-12-11T03:00:00.000Z"); // 4 h Madrid
  });
});
