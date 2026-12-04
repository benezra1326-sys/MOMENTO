/**
 * Actions du back-office. Chacune exige l'accès back-office (admin connecté avec son mot de passe),
 * une raison pour les actions sensibles, et laisse une trace dans AuditEvent (action « bo.* »).
 * Les mêmes fonctions serviront à l'IA (avec validation humaine pour les actions sensibles).
 */
import { z } from "zod";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { Viewer } from "@/lib/auth";
import { logEvent } from "./auth";

const reason = z.string().trim().max(500).default("");

const memberAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("suspend"), reason: z.string().trim().min(3, "Indique une raison.").max(500) }),
  z.object({ action: z.literal("reactivate"), reason }),
  z.object({ action: z.literal("ban"), reason: z.string().trim().min(3, "Indique une raison.").max(500) }),
  z.object({ action: z.literal("grant"), reason }),
  z.object({ action: z.literal("revoke"), reason: z.string().trim().min(3, "Indique une raison.").max(500) }),
  z.object({ action: z.literal("gift"), plan: z.enum(["plus", "black"]), days: z.number().int().min(1).max(365), reason }),
  z.object({ action: z.literal("note"), reason: z.string().trim().min(1, "La note est vide.").max(500) }),
]);

export async function memberAct(admin: Viewer, userId: string, raw: unknown) {
  const input = memberAction.parse(raw);
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true, status: true, premiumUntil: true, premiumSource: true } });
  if (!user || user.status === "DELETED") throw new AppError("NOT_FOUND", "Membre introuvable.");
  if (user.role === "ADMIN" && input.action !== "note") throw new AppError("FORBIDDEN", "Impossible sur un compte administrateur.");
  switch (input.action) {
    case "suspend":
      await prisma.user.update({ where: { id: userId }, data: { status: "SUSPENDED" } });
      await prisma.session.deleteMany({ where: { userId } });
      break;
    case "reactivate":
      await prisma.user.update({ where: { id: userId }, data: { status: "ACTIVE" } });
      break;
    case "ban":
      // Bannir : compte suspendu, accès retiré, invitations annulées, Moments à venir annulés.
      await prisma.user.update({ where: { id: userId }, data: { status: "SUSPENDED", accessStatus: "DECLINED" } });
      await prisma.session.deleteMany({ where: { userId } });
      await prisma.invitation.updateMany({ where: { inviterId: userId, usedById: null, revokedAt: null }, data: { revokedAt: new Date() } });
      await prisma.moment.updateMany({ where: { hostId: userId, status: "PUBLISHED", startsAt: { gt: new Date() } }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: "Annulé par l'équipe Upclose." } });
      break;
    case "grant":
      await prisma.user.update({ where: { id: userId }, data: { accessStatus: "MEMBER", accessGrantedAt: new Date() } });
      break;
    case "revoke":
      await prisma.user.update({ where: { id: userId }, data: { accessStatus: "DECLINED" } });
      await prisma.invitation.updateMany({ where: { inviterId: userId, usedById: null, revokedAt: null }, data: { revokedAt: new Date() } });
      break;
    case "gift": {
      // Offre gratuite : n'écrase jamais un abonnement Stripe en cours.
      if (user.premiumSource === "stripe" && user.premiumUntil && user.premiumUntil > new Date()) throw new AppError("CONFLICT", "Ce membre a déjà un abonnement payant.");
      const from = user.premiumUntil && user.premiumUntil > new Date() ? user.premiumUntil : new Date();
      await prisma.user.update({ where: { id: userId }, data: { premiumUntil: new Date(from.getTime() + input.days * 86_400_000), premiumPlan: input.plan, premiumSource: "offert", premiumInterval: "month", premiumCancelAt: null } });
      break;
    }
    case "note":
      break;
  }
  const detail = input.action === "gift" ? `${input.plan} ${input.days} j${input.reason ? ` · ${input.reason}` : ""}` : input.reason;
  await logEvent(admin.id, `bo.member.${input.action}`, "user", userId, detail);
  return { ok: true };
}

const momentAction = z.object({ action: z.enum(["cancel", "restore"]), reason });

export async function momentAct(admin: Viewer, momentId: string, raw: unknown) {
  const input = momentAction.parse(raw);
  const m = await prisma.moment.findUnique({ where: { id: momentId }, select: { id: true, status: true } });
  if (!m) throw new AppError("NOT_FOUND", "Moment introuvable.");
  if (input.action === "cancel") {
    if (input.reason.length < 3) throw new AppError("VALIDATION", "Indique une raison.");
    await prisma.moment.update({ where: { id: momentId }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: "Retiré par l'équipe Upclose." } });
  } else {
    await prisma.moment.update({ where: { id: momentId }, data: { status: "PUBLISHED", cancelledAt: null, cancelReason: null } });
  }
  await logEvent(admin.id, `bo.moment.${input.action}`, "moment", momentId, input.reason);
  return { ok: true };
}

/** Demandes d'entrée traitées par lot. */
const bulkAccess = z.object({ ids: z.array(z.string().min(1).max(40)).min(1).max(100), approve: z.boolean() });

export async function bulkWaitlist(admin: Viewer, raw: unknown) {
  const { ids, approve } = bulkAccess.parse(raw);
  const { count } = await prisma.user.updateMany({
    where: { id: { in: ids }, accessStatus: "WAITLIST" },
    data: approve ? { accessStatus: "MEMBER", accessGrantedAt: new Date() } : { accessStatus: "DECLINED" },
  });
  await logEvent(admin.id, approve ? "bo.access.bulk_grant" : "bo.access.bulk_decline", "users", ids.slice(0, 20).join(","), `${count} demande(s)`);
  return { ok: true, count };
}

/** Contenu démo : masquer ou réafficher en un clic (réversible), par ville ou partout. */
/** Marque les Moments démo masqués ici, pour ne réafficher que ceux-là. */
const DEMO_MARK = "bo:demo-masque";
const demoAction = z.object({ action: z.enum(["hide", "show"]), city: z.string().trim().max(60).optional() });

export async function demoAct(admin: Viewer, raw: unknown) {
  const { action, city } = demoAction.parse(raw);
  const whereCity = city ? { city } : {};
  let moments = 0, dispos = 0;
  if (action === "hide") {
    moments = (await prisma.moment.updateMany({ where: { isDemo: true, status: "PUBLISHED", ...whereCity }, data: { status: "DRAFT", cancelReason: DEMO_MARK } })).count;
    dispos = (await prisma.availability.updateMany({ where: { isDemo: true, hidden: false, ...whereCity }, data: { hidden: true } })).count;
  } else {
    moments = (await prisma.moment.updateMany({ where: { isDemo: true, status: "DRAFT", cancelReason: DEMO_MARK, ...whereCity }, data: { status: "PUBLISHED", cancelReason: null } })).count;
    dispos = (await prisma.availability.updateMany({ where: { isDemo: true, hidden: true, ...whereCity }, data: { hidden: false } })).count;
  }
  await logEvent(admin.id, `bo.demo.${action}`, "demo", city ?? "partout", `${moments} Moments, ${dispos} dispos`);
  return { ok: true, moments, dispos };
}
