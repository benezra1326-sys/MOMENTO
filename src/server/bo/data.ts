/**
 * Données brutes du back-office : exports CSV et API de lecture pour une IA.
 * Jamais de mot de passe, de jeton ni de selfie. E-mail et téléphone seulement dans l'export membres
 * (téléchargé par un admin connecté avec la double authentification), jamais dans l'API.
 */
import { prisma } from "@/lib/db";
import { dashboard, dayKey, type Range } from "./stats";

type Row = Record<string, string | number | boolean | null>;

export async function membersRows(withContact: boolean): Promise<Row[]> {
  const users = await prisma.user.findMany({
    where: { status: { not: "DELETED" }, isDemo: false },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, username: true, email: true, phone: true, city: true, birthDate: true, gender: true, status: true, accessStatus: true, role: true, instagram: true, photoVerifiedAt: true, premiumPlan: true, premiumUntil: true, premiumSource: true, invitedById: true, createdAt: true, accessGrantedAt: true, _count: { select: { hostedMoments: true, memberships: true, ratingsGot: true, invitesMade: true } } },
  });
  return users.map((u) => ({
    id: u.id, nom: u.name, pseudo: u.username, ...(withContact ? { email: u.email ?? "", telephone: u.phone ?? "" } : {}),
    ville: u.city, annee_naissance: u.birthDate ? u.birthDate.getUTCFullYear() : null, genre: u.gender ?? "", statut: u.status, acces: u.accessStatus, role: u.role,
    instagram: u.instagram ?? "", certifie: !!u.photoVerifiedAt, offre: u.premiumUntil && u.premiumUntil > new Date() ? (u.premiumPlan ?? "plus") : "gratuit", origine_abonnement: u.premiumSource ?? "",
    parrain_id: u.invitedById ?? "", inscrit_le: u.createdAt.toISOString(), membre_le: u.accessGrantedAt?.toISOString() ?? "",
    moments_organises: u._count.hostedMoments, participations: u._count.memberships, notes_recues: u._count.ratingsGot, invitations_creees: u._count.invitesMade,
  }));
}

export async function momentsRows(): Promise<Row[]> {
  const ms = await prisma.moment.findMany({ where: { isDemo: false }, orderBy: { startsAt: "asc" }, select: { id: true, title: true, category: true, city: true, area: true, placeName: true, startsAt: true, capacity: true, status: true, visibility: true, isAdult: true, blackOnly: true, hostId: true, createdAt: true, _count: { select: { memberships: { where: { status: "ACCEPTED" } }, reports: true, ratings: true } } } });
  return ms.map((m) => ({ id: m.id, titre: m.title, type: m.category, ville: m.city, quartier: m.area, lieu: m.placeName, date: m.startsAt.toISOString(), places: m.capacity, participants: m._count.memberships, statut: m.status, visibilite: m.visibility, adulte: m.isAdult, black: m.blackOnly, hote_id: m.hostId, cree_le: m.createdAt.toISOString(), signalements: m._count.reports, notes: m._count.ratings }));
}

export async function participationsRows(): Promise<Row[]> {
  const rows = await prisma.momentMembership.findMany({ where: { moment: { isDemo: false }, user: { isDemo: false } }, orderBy: { createdAt: "asc" }, select: { momentId: true, userId: true, kind: true, status: true, createdAt: true, respondedAt: true } });
  return rows.map((r) => ({ moment_id: r.momentId, membre_id: r.userId, type: r.kind === "REQUEST" ? "demande" : "invitation", statut: r.status, cree_le: r.createdAt.toISOString(), reponse_le: r.respondedAt?.toISOString() ?? "" }));
}

export async function ratingsRows(): Promise<Row[]> {
  const rows = await prisma.rating.findMany({ where: { moment: { isDemo: false } }, orderBy: { createdAt: "asc" }, select: { momentId: true, raterId: true, rateeId: true, rateeIsHost: true, stars: true, punctuality: true, ambiance: true, respect: true, noShow: true, again: true, tags: true, createdAt: true } });
  return rows.map((r) => ({ moment_id: r.momentId, auteur_id: r.raterId, note_id: r.rateeId, hote: r.rateeIsHost, etoiles: r.stars, ponctualite: r.punctuality, ambiance: r.ambiance, respect: r.respect, absent: r.noShow, a_refaire: r.again, qualites: r.tags.join(" "), le: r.createdAt.toISOString() }));
}

export async function dailyRows(): Promise<Row[]> {
  const d = await dashboard(365);
  const map = new Map<string, Row>();
  for (const [key, series] of Object.entries(d.series)) for (const p of series) map.set(p.day, { ...(map.get(p.day) ?? { jour: p.day }), [key]: p.value });
  const cumul = new Map(d.history.map((h) => [h.day, h.value]));
  return [...map.values()].map((r) => ({ ...r, comptes_cumul: cumul.get(String(r.jour)) ?? null }));
}

export function toCsv(rows: Row[]): string {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const cell = (v: unknown) => {
    const s = v == null ? "" : String(v);
    // Protection contre l'injection de formules dans Excel.
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[";\n,]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return "﻿" + [cols.join(";"), ...rows.map((r) => cols.map((c) => cell(r[c])).join(";"))].join("\n");
}

/** Ressources de l'API de lecture (pour une IA). */
export async function apiResource(resource: string, range: Range): Promise<unknown> {
  switch (resource) {
    case "overview": return dashboard(range);
    case "members": return membersRows(false);
    case "moments": return momentsRows();
    case "participations": return participationsRows();
    case "ratings": return ratingsRows();
    case "daily": return dailyRows();
    case "waitlist": return prisma.user.findMany({ where: { accessStatus: "WAITLIST", waitlistAppliedAt: { not: null }, isDemo: false }, select: { id: true, name: true, username: true, city: true, instagram: true, waitlistNote: true, waitlistSponsor: true, waitlistAppliedAt: true, photoVerifiedAt: true } });
    case "reports": return prisma.report.findMany({ where: { status: "OPEN" }, select: { id: true, reason: true, details: true, targetUserId: true, momentId: true, createdAt: true } });
    case "journal": return prisma.auditEvent.findMany({ where: { OR: [{ action: { startsWith: "bo." } }, { action: { startsWith: "security." } }, { action: { startsWith: "access." } }], NOT: { action: { startsWith: "bo.totp" } } }, orderBy: { createdAt: "desc" }, take: 500, select: { action: true, actorId: true, targetType: true, targetId: true, note: true, createdAt: true } });
    default: return null;
  }
}

export const API_RESOURCES = ["overview", "daily", "members", "moments", "participations", "ratings", "waitlist", "reports", "journal"] as const;
export const today = () => dayKey(new Date());
