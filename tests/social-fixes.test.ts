import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { Viewer } from "@/lib/auth";
import { boostMoment, simulatePayment } from "@/server/billing";
import { acceptAllRequests, cancelMembership, requestToJoin } from "@/server/memberships";
import { reputations, submitRatings } from "@/server/ratings";
import { listMessages, postMessage, deleteMessage } from "@/server/messages";
import { convertRemaining } from "@/lib/plan-change";
import { makeMoment, makeUser, resetDb } from "./helpers";

process.env.BILLING_MODE = "simulated";

async function expectCode(p: Promise<unknown>, code: string) {
  await expect(p).rejects.toSatisfy((e: unknown) => e instanceof AppError && e.code === code);
}
async function fresh(v: Viewer): Promise<Viewer> {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: v.id } });
  return { ...v, premiumUntil: u.premiumUntil, premiumPlan: u.premiumPlan };
}
async function accept(momentId: string, user: Viewer, host: Viewer) {
  await prisma.momentMembership.create({ data: { momentId, userId: user.id, initiatorId: host.id, kind: "INVITE", status: "ACCEPTED", respondedAt: new Date() } });
}
async function endMoment(id: string) {
  await prisma.moment.update({ where: { id }, data: { startsAt: new Date(Date.now() - 4 * 3600_000), endsAt: new Date(Date.now() - 3600_000) } });
}

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe("Boost", () => {
  it("4 boosts lancés en même temps : un seul passe (un à la fois, quota respecté)", async () => {
    const host = await makeUser("Hôte", { plan: "plus" });
    const ids = [await makeMoment(host), await makeMoment(host), await makeMoment(host), await makeMoment(host)];
    const results = await Promise.allSettled(ids.map((id) => boostMoment(host, id)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await prisma.moment.count({ where: { id: { in: ids }, boostedUntil: { gt: new Date() } } })).toBe(1);
    expect(await prisma.auditEvent.count({ where: { actorId: host.id, action: "moment.boost" } })).toBe(1);
  });
});

describe("Changement d'offre", () => {
  it("passer d'Upclose+ annuel à Black mensuel convertit le temps restant au lieu de le perdre", async () => {
    const u = await makeUser("Membre");
    await simulatePayment(u, { outcome: "success", plan: "plus", interval: "year" });
    const before = (await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).premiumUntil!;
    const r = await simulatePayment(await fresh(u), { outcome: "success", plan: "black", interval: "month" });
    expect(r.remainingDays).toBeGreaterThanOrEqual(363);
    expect(r.creditDays).toBeGreaterThan(30);
    const after = (await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).premiumUntil!;
    // 30 jours de Black + le crédit : au-delà d'un simple mois.
    expect(after.getTime()).toBeGreaterThan(Date.now() + (30 + (r.creditDays ?? 0) - 1) * 86400_000);
    expect(after.getTime()).toBeLessThan(before.getTime() + 31 * 86400_000);
  });

  it("la conversion garde la valeur payée", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const c = convertRemaining({ plan: "plus", interval: "month", until: new Date("2026-01-31T00:00:00Z") }, { plan: "plus", interval: "month" }, now);
    expect(c).toEqual({ remainingDays: 30, creditDays: 30 });
    expect(convertRemaining({ plan: "plus", interval: "month", until: null }, { plan: "black", interval: "month" }, now).creditDays).toBe(0);
  });
});

describe("Notes", () => {
  it("la même personne deux fois : refus clair et rien n'est enregistré", async () => {
    const host = await makeUser("Hôte");
    const g = await makeUser("Invité");
    const id = await makeMoment(host);
    await accept(id, g, host);
    await endMoment(id);
    await expectCode(submitRatings(g, id, { ratings: [{ userId: host.id, stars: 5 }, { userId: host.id, stars: 4 }] }), "VALIDATION");
    expect(await prisma.rating.count()).toBe(0);
    expect((await submitRatings(g, id, { ratings: [{ userId: host.id, stars: 5 }] })).saved).toBe(1);
  });

  it("« Toujours ponctuel » seulement si la qualité est vraiment citée", async () => {
    const host = await makeUser("Hôte");
    const guests = [await makeUser("A"), await makeUser("B"), await makeUser("C"), await makeUser("D")];
    const id = await makeMoment(host, { capacity: 6 });
    for (const g of guests) await accept(id, g, host);
    await endMoment(id);
    await submitRatings(guests[0], id, { ratings: [{ userId: host.id, stars: 5, tags: ["ponctuel", "organise"] }] });
    for (const g of guests.slice(1)) await submitRatings(g, id, { ratings: [{ userId: host.id, stars: 5, tags: ["sympa"] }] });
    let rep = (await reputations([host.id])).get(host.id)!;
    expect(rep.badges).not.toContain("Toujours ponctuel(le)");
    expect(rep.badges).not.toContain("Excellent organisateur");
    expect(rep.badges).toContain("Hôte apprécié");

    const id2 = await makeMoment(host, { capacity: 6 });
    for (const g of guests) await accept(id2, g, host);
    await endMoment(id2);
    for (const g of guests) await submitRatings(g, id2, { ratings: [{ userId: host.id, stars: 5, tags: ["ponctuel", "organise"] }] });
    rep = (await reputations([host.id])).get(host.id)!;
    expect(rep.badges).toContain("Toujours ponctuel(le)");
    expect(rep.badges).toContain("Excellent organisateur");
  });
});

describe("Liste d'attente et demandes", () => {
  it("Moment complet : la demande passe en liste d'attente, puis récupère la place libérée", async () => {
    const host = await makeUser("Hôte");
    const a = await makeUser("A");
    const b = await makeUser("B");
    const id = await makeMoment(host, { capacity: 1, visibility: "PUBLIC" });
    const ra = await requestToJoin(a, id, {});
    expect(ra.status).toBe("ACCEPTED");
    const rb = await requestToJoin(b, id, { message: "Je prends la place si elle se libère" });
    expect(rb.status).toBe("PENDING");
    expect(rb.waitlisted).toBe(true);
    await cancelMembership(a, ra.id);
    const mb = await prisma.momentMembership.findUniqueOrThrow({ where: { id: rb.id } });
    expect(mb.status).toBe("ACCEPTED");
    expect(await prisma.notification.count({ where: { userId: b.id, type: "REQUEST_ACCEPTED" } })).toBe(1);
  });

  it("rejoindre, quitter, rejoindre : l'hôte n'est pas inondé de notifications", async () => {
    const host = await makeUser("Hôte");
    const a = await makeUser("A");
    const id = await makeMoment(host, { capacity: 3, visibility: "PUBLIC" });
    for (let i = 0; i < 3; i++) {
      const r = await requestToJoin(a, id, {});
      await cancelMembership(a, r.id);
    }
    await requestToJoin(a, id, {});
    // Au plus une notification « a rejoint » et une « ne pourra plus venir », remontées à chaque fois.
    const notifs = await prisma.notification.findMany({ where: { userId: host.id, actorId: a.id }, orderBy: { createdAt: "desc" } });
    expect(notifs.map((n) => n.type)).toEqual(["JOIN_REQUEST", "MEMBER_LEFT"]);
  });

  it("Tout accepter : dans l'ordre d'arrivée, sans dépasser les places", async () => {
    const host = await makeUser("Hôte");
    const people = [await makeUser("A"), await makeUser("B"), await makeUser("C")];
    const id = await makeMoment(host, { capacity: 2 });
    for (const p of people) await requestToJoin(p, id, {});
    const r = await acceptAllRequests(host, id);
    expect(r).toEqual({ accepted: 2, stillPending: 1 });
    expect(await prisma.momentMembership.count({ where: { momentId: id, status: "ACCEPTED" } })).toBe(2);
    const last = await prisma.momentMembership.findFirstOrThrow({ where: { momentId: id, userId: people[2].id } });
    expect(last.status).toBe("PENDING");
    await expectCode(acceptAllRequests(people[0], id), "FORBIDDEN");
  });
});

describe("Discussion", () => {
  it("la liste complète renvoie aussi les messages arrivés juste avant le mien, et pas les messages retirés", async () => {
    const host = await makeUser("Hôte");
    const g = await makeUser("Invité");
    const id = await makeMoment(host);
    await accept(id, g, host);
    const fromGuest = await postMessage(g, id, { body: "J'arrive dans 5 min" });
    const mine = await postMessage(host, id, { body: "Super, à tout de suite" });
    const gone = await postMessage(g, id, { body: "oups" });
    await deleteMessage(g, id, gone.id);
    const list = await listMessages(host, id);
    expect(list.map((m) => m.id)).toEqual([fromGuest.id, mine.id]);
  });
});
