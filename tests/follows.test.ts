import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { Viewer } from "@/lib/auth";
import { requestToJoin, respondToMembership } from "@/server/memberships";
import { followedMoments, getFeed, getMomentDetail, publishMoment } from "@/server/moments";
import { createGroup, follow, followState, myPeople, peopleOfMoment, unfollow } from "@/server/follows";
import { makeMoment, makeUser, resetDb } from "./helpers";

async function expectCode(p: Promise<unknown>, code: string) {
  await expect(p).rejects.toSatisfy((e: unknown) => e instanceof AppError && e.code === code);
}

/** Un Moment vécu ensemble : l'invité est accepté, puis le Moment est passé. */
async function livedTogether(host: Viewer, guest: Viewer) {
  const id = await makeMoment(host, { capacity: 4 });
  const req = await requestToJoin(guest, id, { message: "Salut" });
  await respondToMembership(host, req.id, "accept");
  await prisma.moment.update({ where: { id }, data: { startsAt: new Date(Date.now() - 3 * 3600_000), endsAt: new Date(Date.now() - 3600_000) } });
  return id;
}

const feedIds = async (v: Viewer) => (await getFeed(v, {})).items.map((m) => m.id);

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe("Suivre ses gens", () => {
  it("on ne suit que quelqu'un avec qui on a vécu un Moment", async () => {
    const a = await makeUser("Avi");
    const b = await makeUser("Salomé");
    const stranger = await makeUser("Inconnu");
    await livedTogether(a, b);
    await expectCode(follow(a, { username: stranger.username }), "FORBIDDEN");
    await expectCode(follow(a, { username: a.username }), "VALIDATION");
    await expect(follow(b, { username: a.username })).resolves.toEqual({ following: true });
    expect(await followState(b, a.id)).toEqual({ following: true, canFollow: true });
    expect(await followState(stranger, a.id)).toEqual({ following: false, canFollow: false });
    await unfollow(b, { username: a.username });
    expect(await followState(b, a.id)).toEqual({ following: false, canFollow: true });
  });

  it("après la note, la liste des gens présents, sans moi", async () => {
    const a = await makeUser("Avi");
    const b = await makeUser("Salomé");
    const id = await livedTogether(a, b);
    const list = await peopleOfMoment(b, id);
    expect(list.map((p) => p.person.id)).toEqual([a.id]);
    await expectCode(peopleOfMoment(await makeUser(), id), "FORBIDDEN");
  });

  it("« Tes gens » montre les Moments à venir des personnes suivies", async () => {
    const a = await makeUser("Avi");
    const b = await makeUser("Salomé");
    await livedTogether(a, b);
    await follow(b, { username: a.username });
    const next = await makeMoment(a);
    expect((await followedMoments(b)).map((m) => m.id)).toEqual([next]);
  });

  it("« Seulement mes gens » : invisible pour les autres, visible pour les gens suivis par l'hôte", async () => {
    const host = await makeUser("Hôte");
    const friend = await makeUser("Amie");
    const other = await makeUser("Autre");
    await livedTogether(host, friend);
    // Sans suivre personne, on ne peut pas réserver un Moment à ses gens.
    await expectCode(makeMoment(host, { circle: "ONLY" }), "VALIDATION");
    await follow(host, { username: friend.username });
    const id = await makeMoment(host, { circle: "ONLY" });
    expect(await feedIds(friend)).toContain(id);
    expect(await feedIds(other)).not.toContain(id);
    await expectCode(getMomentDetail(other, id), "NOT_FOUND");
    await expectCode(requestToJoin(other, id, { message: "Je peux ?" }), "NOT_FOUND");
    await expect(requestToJoin(friend, id, { message: "Je viens" })).resolves.toBeTruthy();
  });

  it("« Mes gens d'abord » s'ouvre à tous après 2 h", async () => {
    const host = await makeUser("Hôte");
    const friend = await makeUser("Ami");
    const other = await makeUser("Autre");
    await livedTogether(host, friend);
    await follow(host, { username: friend.username });
    const id = await makeMoment(host, { circle: "FIRST" });
    const m = await prisma.moment.findUniqueOrThrow({ where: { id } });
    expect(m.circleUntil!.getTime()).toBeGreaterThan(Date.now() + 1.9 * 3600_000);
    expect(await feedIds(other)).not.toContain(id);
    expect(await feedIds(friend)).toContain(id);
    await prisma.moment.update({ where: { id }, data: { circleUntil: new Date(Date.now() - 1000) } });
    expect(await feedIds(other)).toContain(id);
  });

  it("un groupe : seuls ses membres voient le Moment réservé", async () => {
    const host = await makeUser("Hôte");
    const padel = await makeUser("Padel");
    const soiree = await makeUser("Soirée");
    await livedTogether(host, padel);
    await livedTogether(host, soiree);
    await follow(host, { username: padel.username });
    await follow(host, { username: soiree.username });
    const g = await createGroup(host, { name: "Padel", usernames: [padel.username, "@inconnu"] });
    expect((await myPeople(host)).groups).toEqual([{ id: g.id, name: "Padel", count: 1 }]);
    const id = await makeMoment(host, { circle: "ONLY", circleGroupId: g.id });
    expect(await feedIds(padel)).toContain(id);
    expect(await feedIds(soiree)).not.toContain(id);
    // Le groupe d'un autre ne peut pas être utilisé.
    await expectCode(makeMoment(padel, { circle: "ONLY", circleGroupId: g.id }), "NOT_FOUND");
  });

  it("un brouillon « mes gens d'abord » compte ses 2 h à partir de la publication", async () => {
    const host = await makeUser("Hôte");
    const friend = await makeUser("Ami");
    await livedTogether(host, friend);
    await follow(host, { username: friend.username });
    const id = await makeMoment(host, { circle: "FIRST", publish: false });
    await prisma.moment.update({ where: { id }, data: { circleUntil: new Date(Date.now() - 1000) } });
    await publishMoment(host, id);
    const m = await prisma.moment.findUniqueOrThrow({ where: { id } });
    expect(m.circleUntil!.getTime()).toBeGreaterThan(Date.now() + 1.9 * 3600_000);
  });
});
