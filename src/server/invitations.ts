import { randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { isMember, requireActive, requireMember, type Viewer } from "@/lib/auth";
import { ageOn } from "./verification";
import { reputations } from "./ratings";
import { logSecurityEvent } from "./security";

/**
 * Lancement sur invitation, « pour garder la confiance » (jamais un club élitiste : on filtre sur le
 * comportement, pas sur le statut ni le nombre d'abonnés).
 * - Chaque membre a 3 invitations personnelles (liens à usage unique). L'équipe en a autant qu'elle veut.
 * - Le parrain répond de ses invités : un invité signalé ou suspendu gèle ses invitations.
 * - De mauvaises notes gèlent les invitations, puis la modération peut retirer l'accès.
 * - Les autres s'inscrivent en liste d'attente (photo + vidéo de vérification + Instagram) et l'équipe valide.
 */

export const INVITES_PER_MEMBER = Number(process.env.INVITES_PER_MEMBER) > 0 ? Number(process.env.INVITES_PER_MEMBER) : 3;

/** Seuils de confiance (moyenne sur 5, avec au moins 3 avis). */
export const TRUST = {
  /** Sous cette moyenne, les invitations sont gelées. */
  freezeBelow: 3.5,
  /** Sous cette moyenne, le profil remonte dans « À surveiller » pour un éventuel retrait d'accès. */
  watchBelow: 3,
  /** Absences (« pas venu ») à partir desquelles les invitations sont gelées. */
  noShows: 3,
  /** Signalements (non classés sans suite) reçus par la personne. */
  ownReports: 2,
  /** Signalements reçus par l'ensemble de ses invités. */
  inviteeReports: 2,
} as const;

const SITE_URL = (process.env.APP_URL || "https://upclose.world").replace(/\/$/, "");
export const inviteUrl = (code: string) => `${SITE_URL}/invitation/${code}`;

/** Code lisible, sans caractères ambigus (0/O, 1/I/L). */
function newCode() {
  const alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
  const bytes = randomBytes(8);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

export function normalizeCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.trim().replace(/^.*\/invitation\//i, "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  return /^[A-Z0-9]{6,16}$/.test(code) ? code : null;
}

export type Standing = { frozen: boolean; watch: boolean; reasons: string[] };

/** Confiance d'un ou plusieurs membres : notes, absences, signalements reçus et ceux de leurs invités. */
export async function standings(userIds: string[]): Promise<Map<string, Standing>> {
  const ids = [...new Set(userIds)];
  const out = new Map<string, Standing>();
  if (!ids.length) return out;
  const reps = await reputations(ids);
  const invitees = await prisma.user.findMany({ where: { invitedById: { in: ids } }, select: { id: true, invitedById: true, status: true } });
  const targets = [...ids, ...invitees.map((i) => i.id)];
  const reports = await prisma.report.groupBy({ by: ["targetUserId"], where: { targetUserId: { in: targets }, status: { not: "DISMISSED" } }, _count: { _all: true } });
  const reportsOf = new Map(reports.map((r) => [r.targetUserId as string, r._count._all]));
  for (const id of ids) {
    const rep = reps.get(id);
    const reasons: string[] = [];
    let frozen = false;
    let watch = false;
    if (rep?.avg != null && rep.avg < TRUST.freezeBelow) {
      frozen = true;
      reasons.push(`Note moyenne ${rep.avg.toFixed(1).replace(".", ",")}/5`);
      if (rep.avg < TRUST.watchBelow) watch = true;
    }
    if (rep && rep.noShows >= TRUST.noShows) {
      frozen = true;
      watch = watch || rep.noShows >= TRUST.noShows + 1;
      reasons.push(`${rep.noShows} absences`);
    }
    const own = reportsOf.get(id) ?? 0;
    if (own >= TRUST.ownReports) {
      frozen = true;
      watch = true;
      reasons.push(`${own} signalements reçus`);
    }
    const mine = invitees.filter((i) => i.invitedById === id);
    const suspended = mine.filter((i) => i.status === "SUSPENDED").length;
    const inviteeReports = mine.reduce((n, i) => n + (reportsOf.get(i.id) ?? 0), 0);
    if (suspended > 0) {
      frozen = true;
      reasons.push(suspended > 1 ? `${suspended} invités suspendus` : "Un invité suspendu");
    }
    if (inviteeReports >= TRUST.inviteeReports) {
      frozen = true;
      reasons.push(`${inviteeReports} signalements sur ses invités`);
    }
    out.set(id, { frozen, watch, reasons });
  }
  return out;
}

// ——— Mes invitations ———

export async function myInvitations(viewerIn: Viewer | null) {
  const viewer = requireMember(viewerIn);
  const unlimited = viewer.role === "ADMIN";
  const rows = await prisma.invitation.findMany({
    where: { inviterId: viewer.id, revokedAt: null },
    orderBy: { createdAt: "desc" },
    take: unlimited ? 50 : 20,
    include: { usedBy: { select: { name: true, username: true, photoUrl: true } } },
  });
  const standing = unlimited ? { frozen: false, watch: false, reasons: [] } : (await standings([viewer.id])).get(viewer.id)!;
  const used = unlimited ? 0 : await prisma.invitation.count({ where: { inviterId: viewer.id, revokedAt: null } });
  return {
    unlimited,
    total: unlimited ? null : INVITES_PER_MEMBER,
    remaining: unlimited ? null : Math.max(0, INVITES_PER_MEMBER - used),
    frozen: standing.frozen,
    invitations: rows.map((r) => ({
      id: r.id,
      code: r.code,
      url: inviteUrl(r.code),
      note: r.note,
      createdAt: r.createdAt.toISOString(),
      usedAt: r.usedAt ? r.usedAt.toISOString() : null,
      usedBy: r.usedBy,
    })),
  };
}

const createSchema = z.object({ note: z.string().trim().max(60).default("") });

export async function createInvitation(viewerIn: Viewer | null, raw: unknown) {
  const viewer = requireMember(viewerIn);
  const { note } = createSchema.parse(raw ?? {});
  if (viewer.role !== "ADMIN") {
    const standing = (await standings([viewer.id])).get(viewer.id)!;
    if (standing.frozen) {
      throw new AppError("INVITATIONS_FROZEN", "Tes invitations sont en pause pour le moment. Elles reviennent quand tout va bien avec tes Moments et tes invités.");
    }
    const used = await prisma.invitation.count({ where: { inviterId: viewer.id, revokedAt: null } });
    if (used >= INVITES_PER_MEMBER) throw new AppError("INVITATIONS_USED", `Tu as utilisé tes ${INVITES_PER_MEMBER} invitations.`);
  }
  for (let i = 0; i < 3; i++) {
    try {
      const row = await prisma.invitation.create({ data: { code: newCode(), inviterId: viewer.id, note } });
      return { id: row.id, code: row.code, url: inviteUrl(row.code) };
    } catch {
      // Code déjà pris (très improbable) : on en tire un autre.
    }
  }
  throw new AppError("INTERNAL", "Impossible de créer l'invitation. Réessaie.");
}

/** Annule une invitation pas encore utilisée : elle redevient disponible. */
export async function revokeInvitation(viewerIn: Viewer | null, id: string) {
  const viewer = requireMember(viewerIn);
  const { count } = await prisma.invitation.updateMany({ where: { id, inviterId: viewer.id, usedById: null, revokedAt: null }, data: { revokedAt: new Date() } });
  if (!count) throw new AppError("NOT_FOUND", "Invitation introuvable ou déjà utilisée.");
  return { ok: true };
}

// ——— Lien d'invitation ———

/** Aperçu public d'un lien d'invitation (prénom et photo du parrain). */
export async function invitationPreview(raw: unknown) {
  const code = normalizeCode(raw);
  if (!code) return null;
  const inv = await prisma.invitation.findUnique({
    where: { code },
    include: { inviter: { select: { name: true, photoUrl: true, status: true } } },
  });
  if (!inv || inv.revokedAt || inv.inviter.status !== "ACTIVE") return null;
  return { code, used: !!inv.usedById, inviter: { name: inv.inviter.name.split(" ")[0], photoUrl: inv.inviter.photoUrl } };
}

/**
 * Utilise une invitation pour un compte en liste d'attente : il devient membre et le parrain est noté.
 * Sans effet (et sans consommer l'invitation) si le compte est déjà membre.
 */
export async function redeemInvitation(userId: string, raw: unknown): Promise<{ ok: boolean; already?: boolean; message?: string }> {
  const code = normalizeCode(raw);
  if (!code) return { ok: false, message: "Ce code d'invitation n'est pas valide." };
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true, isDemo: true, role: true, accessStatus: true, status: true } });
    if (!user || user.status !== "ACTIVE") return { ok: false, message: "Compte indisponible." };
    if (isMember(user)) return { ok: true, already: true };
    const inv = await tx.invitation.findUnique({ where: { code }, include: { inviter: { select: { id: true, status: true, accessStatus: true, role: true, isDemo: true } } } });
    if (!inv || inv.revokedAt || inv.inviter.status !== "ACTIVE" || !isMember(inv.inviter)) return { ok: false, message: "Ce code d'invitation n'est pas valide." };
    if (inv.inviterId === userId) return { ok: false, message: "Tu ne peux pas utiliser ta propre invitation." };
    if (inv.usedById) return { ok: false, message: "Cette invitation a déjà été utilisée. Demande un nouveau lien à la personne qui t'a invité(e)." };
    const claimed = await tx.invitation.updateMany({ where: { id: inv.id, usedById: null }, data: { usedById: userId, usedAt: new Date() } });
    if (!claimed.count) return { ok: false, message: "Cette invitation a déjà été utilisée." };
    await tx.user.update({ where: { id: userId }, data: { accessStatus: "MEMBER", accessGrantedAt: new Date(), invitedById: inv.inviterId } });
    return { ok: true };
  });
}

export async function redeemForViewer(viewerIn: Viewer | null, raw: unknown) {
  const viewer = requireActive(viewerIn);
  const res = await redeemInvitation(viewer.id, (raw as { code?: unknown } | null)?.code);
  if (!res.ok) {
    await logSecurityEvent("token_invalid", { userId: viewer.id, kind: "invitation" });
    throw new AppError("VALIDATION", res.message ?? "Ce code d'invitation n'est pas valide.");
  }
  return { ok: true };
}

// ——— Liste d'attente ———

export async function myWaitlist(viewerIn: Viewer | null) {
  const viewer = requireActive(viewerIn);
  const u = await prisma.user.findUniqueOrThrow({
    where: { id: viewer.id },
    select: { accessStatus: true, waitlistAppliedAt: true, waitlistNote: true, waitlistSponsor: true, instagram: true, photoUrl: true, photoVerifiedAt: true, name: true, city: true },
  });
  return {
    member: isMember(viewer),
    status: u.accessStatus,
    appliedAt: u.waitlistAppliedAt ? u.waitlistAppliedAt.toISOString() : null,
    note: u.waitlistNote,
    sponsor: u.waitlistSponsor,
    instagram: u.instagram ?? "",
    hasPhoto: !!u.photoUrl,
    certified: !!u.photoVerifiedAt && !!u.photoUrl,
    certificationPending: !!viewer.verificationPending,
    name: u.name,
    city: u.city,
  };
}

const applySchema = z.object({
  instagram: z
    .string()
    .trim()
    .transform((v) => v.replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/[/?].*$/, ""))
    .refine((v) => /^[a-zA-Z0-9._]{1,30}$/.test(v), "Indique ton compte Instagram (par exemple @prenom.nom)."),
  note: z.string().trim().max(300).default(""),
  /** Pseudo d'un membre qui la connaît (facultatif). */
  sponsor: z.string().trim().max(40).transform((v) => v.replace(/^@/, "").toLowerCase()).default(""),
  city: z.string().trim().max(60).optional(),
});

export async function applyToWaitlist(viewerIn: Viewer | null, raw: unknown) {
  const viewer = requireActive(viewerIn);
  if (isMember(viewer)) return { ok: true, member: true };
  const input = applySchema.parse(raw ?? {});
  const u = await prisma.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { accessStatus: true, photoUrl: true, photoVerifiedAt: true } });
  if (u.accessStatus === "DECLINED") throw new AppError("FORBIDDEN", "Ta demande a déjà été étudiée.");
  if (!u.photoUrl || (!u.photoVerifiedAt && !viewer.verificationPending)) {
    throw new AppError("CERTIFICATION_REQUIRED", "Ajoute ta photo et fais la courte vidéo de vérification avant d'envoyer ta demande.");
  }
  await prisma.user.update({
    where: { id: viewer.id },
    data: { instagram: input.instagram, waitlistNote: input.note, waitlistSponsor: input.sponsor, waitlistAppliedAt: new Date(), ...(input.city ? { city: input.city } : {}) },
  });
  return { ok: true, member: false, instagram: input.instagram };
}

// ——— Administration ———

async function requireAdmin(viewerIn: Viewer | null) {
  const viewer = requireActive(viewerIn);
  if (viewer.role !== "ADMIN") {
    await logSecurityEvent("admin_denied", { userId: viewer.id });
    throw new AppError("FORBIDDEN", "Réservé à l'équipe.");
  }
  return viewer;
}

export async function waitlistQueue(viewerIn: Viewer | null) {
  await requireAdmin(viewerIn);
  const rows = await prisma.user.findMany({
    where: { accessStatus: "WAITLIST", isDemo: false, status: "ACTIVE", waitlistAppliedAt: { not: null } },
    orderBy: { waitlistAppliedAt: "asc" },
    take: 100,
    select: {
      id: true, name: true, username: true, photoUrl: true, city: true, instagram: true, waitlistNote: true, waitlistSponsor: true, waitlistAppliedAt: true, birthDate: true, photoVerifiedAt: true, createdAt: true, gallery: true,
      verifications: { where: { status: "PENDING" }, select: { id: true }, take: 1 },
    },
  });
  // Membre cité comme « connaît la personne » : on vérifie qu'il existe et on montre sa confiance.
  const handles = [...new Set(rows.map((r) => r.waitlistSponsor).filter(Boolean))];
  const sponsors = handles.length
    ? await prisma.user.findMany({ where: { username: { in: handles }, accessStatus: "MEMBER", status: "ACTIVE", isDemo: false }, select: { id: true, username: true, name: true } })
    : [];
  const st = await standings(sponsors.map((s) => s.id));
  const sponsorBy = new Map(sponsors.map((s) => [s.username, { username: s.username, name: s.name, trusted: !st.get(s.id)?.frozen }]));
  const notApplied = await prisma.user.count({ where: { accessStatus: "WAITLIST", isDemo: false, status: "ACTIVE", waitlistAppliedAt: null } });
  return {
    notApplied,
    items: rows.map((r) => ({
      id: r.id,
      name: r.name,
      username: r.username,
      photoUrl: r.photoUrl,
      gallery: r.gallery.slice(0, 3),
      city: r.city,
      instagram: r.instagram,
      note: r.waitlistNote,
      sponsorHandle: r.waitlistSponsor,
      sponsor: sponsorBy.get(r.waitlistSponsor) ?? null,
      appliedAt: r.waitlistAppliedAt!.toISOString(),
      age: r.birthDate ? ageOn(r.birthDate) : null,
      certified: !!r.photoVerifiedAt,
      certificationPending: r.verifications.length > 0,
    })),
  };
}

const reviewSchema = z.object({ approve: z.boolean() });

export async function reviewWaitlist(viewerIn: Viewer | null, userId: string, raw: unknown) {
  const admin = await requireAdmin(viewerIn);
  const { approve } = reviewSchema.parse(raw ?? {});
  const { count } = await prisma.user.updateMany({
    where: { id: userId, accessStatus: "WAITLIST" },
    data: approve ? { accessStatus: "MEMBER", accessGrantedAt: new Date() } : { accessStatus: "DECLINED" },
  });
  if (!count) throw new AppError("NOT_FOUND", "Demande déjà traitée.");
  await prisma.auditEvent.create({ data: { actorId: admin.id, action: approve ? "access.grant" : "access.decline", targetType: "User", targetId: userId } });
  return { ok: true };
}

/** Membres à surveiller : notes basses, absences, signalements, ou invités signalés. */
export async function membersToWatch(viewerIn: Viewer | null) {
  await requireAdmin(viewerIn);
  const reported = await prisma.report.findMany({ where: { targetUserId: { not: null }, status: { not: "DISMISSED" } }, select: { targetUserId: true }, distinct: ["targetUserId"], take: 500 });
  const lowRated = await prisma.rating.findMany({ where: { OR: [{ stars: { lte: 2 } }, { noShow: true }] }, select: { rateeId: true }, distinct: ["rateeId"], take: 500 });
  const reportedIds = reported.map((r) => r.targetUserId as string);
  // Les parrains des personnes signalées sont concernés aussi.
  const sponsors = await prisma.user.findMany({ where: { id: { in: reportedIds }, invitedById: { not: null } }, select: { invitedById: true } });
  const ids = [...new Set([...reportedIds, ...lowRated.map((r) => r.rateeId), ...sponsors.map((s) => s.invitedById as string)])];
  if (!ids.length) return [];
  const users = await prisma.user.findMany({
    where: { id: { in: ids }, isDemo: false, status: "ACTIVE", accessStatus: "MEMBER", role: "USER" },
    select: { id: true, name: true, username: true, photoUrl: true, invitedBy: { select: { username: true, name: true } } },
  });
  const st = await standings(users.map((u) => u.id));
  return users
    .map((u) => ({ ...u, standing: st.get(u.id)! }))
    .filter((u) => u.standing.frozen)
    .sort((a, b) => Number(b.standing.watch) - Number(a.standing.watch))
    .map((u) => ({ id: u.id, name: u.name, username: u.username, photoUrl: u.photoUrl, sponsor: u.invitedBy, watch: u.standing.watch, reasons: u.standing.reasons }));
}

/** Retire l'accès d'un membre : il repasse hors de l'app, ses invitations non utilisées sont annulées. */
export async function revokeAccess(viewerIn: Viewer | null, userId: string) {
  const admin = await requireAdmin(viewerIn);
  const { count } = await prisma.user.updateMany({ where: { id: userId, role: "USER", accessStatus: "MEMBER" }, data: { accessStatus: "DECLINED" } });
  if (!count) throw new AppError("NOT_FOUND", "Membre introuvable.");
  await prisma.invitation.updateMany({ where: { inviterId: userId, usedById: null, revokedAt: null }, data: { revokedAt: new Date() } });
  await prisma.auditEvent.create({ data: { actorId: admin.id, action: "access.revoke", targetType: "User", targetId: userId } });
  return { ok: true };
}
