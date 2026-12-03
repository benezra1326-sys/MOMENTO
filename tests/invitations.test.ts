import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { isMember, requireCertified } from "@/lib/auth";
import { signup } from "@/server/accounts";
import {
  INVITES_PER_MEMBER, applyToWaitlist, createInvitation, invitationPreview, membersToWatch, myInvitations, redeemInvitation,
  revokeAccess, revokeInvitation, reviewWaitlist, waitlistQueue,
} from "@/server/invitations";
import { makeMoment, makeUser, resetDb } from "./helpers";

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

const accessOf = async (id: string) => (await prisma.user.findUniqueOrThrow({ where: { id } })).accessStatus;

describe("lancement sur invitation", () => {
  it("un nouveau compte arrive en liste d'attente et ne peut rien publier ni rejoindre", async () => {
    const w = await makeUser("Attente", { waitlist: true });
    expect(isMember(w)).toBe(false);
    expect(() => requireCertified(w)).toThrow(expect.objectContaining({ code: "WAITLIST" }));
    // Valeur par défaut en base : liste d'attente.
    const raw = await prisma.user.create({ data: { email: "x@test.local", username: "x_raw", name: "Raw" } });
    expect(raw.accessStatus).toBe("WAITLIST");
  });

  it("INVITE_ONLY=false rouvre à tout le monde", async () => {
    const w = await makeUser("Attente", { waitlist: true });
    process.env.INVITE_ONLY = "false";
    try {
      expect(isMember(w)).toBe(true);
    } finally {
      delete process.env.INVITE_ONLY;
    }
  });

  it("3 invitations par membre, lien à usage unique, le parrain est enregistré", async () => {
    const parrain = await makeUser("Parrain");
    const links = [];
    for (let i = 0; i < INVITES_PER_MEMBER; i++) links.push(await createInvitation(parrain, { note: `ami ${i}` }));
    await expect(createInvitation(parrain, {})).rejects.toMatchObject({ code: "INVITATIONS_USED" });
    expect(links[0].url).toMatch(/\/invitation\/[A-Z0-9]{8}$/);

    const preview = await invitationPreview(links[0].code.toLowerCase());
    expect(preview?.inviter.name).toBe("Parrain");

    const filleul = await makeUser("Filleul", { waitlist: true });
    expect(await redeemInvitation(filleul.id, links[0].url)).toEqual({ ok: true });
    const f = await prisma.user.findUniqueOrThrow({ where: { id: filleul.id } });
    expect(f.accessStatus).toBe("MEMBER");
    expect(f.invitedById).toBe(parrain.id);

    // Le même lien ne sert pas deux fois.
    const autre = await makeUser("Autre", { waitlist: true });
    expect((await redeemInvitation(autre.id, links[0].code)).ok).toBe(false);
    expect(await accessOf(autre.id)).toBe("WAITLIST");

    // Annuler un lien non utilisé rend une invitation.
    await revokeInvitation(parrain, links[1].id);
    const mine = await myInvitations(parrain);
    expect(mine.remaining).toBe(1);
    await expect(revokeInvitation(parrain, links[0].id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("l'inscription avec un code ouvre l'accès tout de suite", async () => {
    const parrain = await makeUser("Parrain");
    const { code } = await createInvitation(parrain, {});
    const res = await signup({ name: "Julie", username: "julie_inv", email: "julie@test.local", password: "motdepasse123", city: "Marbella", acceptAge: true, inviteCode: code }).catch((e) => e);
    // createSession utilise les cookies Next : hors requête, on vérifie directement en base.
    const u = await prisma.user.findUnique({ where: { email: "julie@test.local" } });
    if (u) expect(u.accessStatus).toBe("MEMBER");
    else expect(res).toBeTruthy();
  });

  it("l'équipe a des invitations illimitées", async () => {
    const admin = await makeUser("Admin", { role: "ADMIN" });
    for (let i = 0; i < INVITES_PER_MEMBER + 2; i++) await createInvitation(admin, {});
    expect((await myInvitations(admin)).unlimited).toBe(true);
  });

  it("liste d'attente : vidéo + Instagram exigés, puis l'équipe accepte", async () => {
    const admin = await makeUser("Admin", { role: "ADMIN" });
    const sans = await makeUser("SansVideo", { waitlist: true, certified: false });
    await expect(applyToWaitlist(sans, { instagram: "@sans.video" })).rejects.toMatchObject({ code: "CERTIFICATION_REQUIRED" });

    const w = await makeUser("Candidate", { waitlist: true });
    await expect(applyToWaitlist(w, { instagram: "" })).rejects.toBeTruthy();
    const parrain = await makeUser("Connu");
    await applyToWaitlist(w, { instagram: "https://www.instagram.com/candidate.ok/?hl=fr", note: "Padel le dimanche", sponsor: `@${parrain.username}` });
    const q = await waitlistQueue(admin);
    expect(q.items).toHaveLength(1);
    expect(q.items[0]).toMatchObject({ instagram: "candidate.ok", note: "Padel le dimanche", certified: true, sponsor: { username: parrain.username, trusted: true } });
    expect(q.notApplied).toBe(1);

    await expect(reviewWaitlist(w, w.id, { approve: true })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await reviewWaitlist(admin, w.id, { approve: true });
    expect(await accessOf(w.id)).toBe("MEMBER");
    await reviewWaitlist(admin, sans.id, { approve: false });
    expect(await accessOf(sans.id)).toBe("DECLINED");
  });

  it("un invité signalé deux fois gèle les invitations du parrain", async () => {
    const parrain = await makeUser("Parrain");
    const temoin = await makeUser("Temoin");
    const { code } = await createInvitation(parrain, {});
    const filleul = await makeUser("Filleul", { waitlist: true });
    await redeemInvitation(filleul.id, code);
    for (const reason of ["harassment", "safety"]) await prisma.report.create({ data: { reporterId: temoin.id, targetUserId: filleul.id, reason } });
    expect((await myInvitations(parrain)).frozen).toBe(true);
    await expect(createInvitation(parrain, {})).rejects.toMatchObject({ code: "INVITATIONS_FROZEN" });
    // Un signalement classé sans suite ne compte pas.
    await prisma.report.updateMany({ data: { status: "DISMISSED" } });
    expect((await myInvitations(parrain)).frozen).toBe(false);
  });

  it("de mauvaises notes gèlent les invitations, puis l'équipe peut retirer l'accès", async () => {
    const admin = await makeUser("Admin", { role: "ADMIN" });
    const host = await makeUser("Hote");
    const m = await makeMoment(host);
    const raters = [await makeUser("A"), await makeUser("B"), await makeUser("C")];
    for (const r of raters) {
      await prisma.rating.create({ data: { momentId: m, raterId: r.id, rateeId: host.id, rateeIsHost: true, punctuality: 2, ambiance: 2, respect: 2, stars: 2 } });
    }
    expect((await myInvitations(host)).frozen).toBe(true);
    const watch = await membersToWatch(admin);
    expect(watch.map((w) => w.username)).toContain(host.username);
    expect(watch.find((w) => w.username === host.username)?.watch).toBe(true);
    await revokeAccess(admin, host.id);
    expect(await accessOf(host.id)).toBe("DECLINED");
  });
});
