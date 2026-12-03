import { randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { hashSecret, requireActive, type Viewer } from "@/lib/auth";
import { momentEnd } from "@/lib/time";
import { blockedUserIds, isBlockedBetween } from "./safety";
import { personSelect, toPerson } from "./mappers";
import type { PersonSummary } from "./types";

/**
 * Proches (Bible, chapitre 12 : « partager volontairement les informations d'un rendez-vous avec un proche »).
 *
 * 1. « Prévenir un proche » : un participant confirmé (ou l'hôte) crée un lien privé pour un Moment.
 *    Le lien montre où, quand, avec qui et jusqu'à quelle heure. Il n'exige pas de compte et expire
 *    12 h après l'heure choisie. Seul le hachage du jeton est stocké.
 * 2. « Mes proches » : la personne choisit qui voit les Moments qu'elle vit (heure, lieu public, hôte,
 *    jamais l'adresse exacte ni les Moments 18+). Un proche qui ouvre un lien peut aussi le devenir,
 *    une seule fois par lien ; la personne le voit dans sa liste et peut le retirer.
 */

const MAX_SHARES_PER_HOUR = 20;
const MAX_CLOSE_FRIENDS = 50;
/** Le lien reste lisible un peu après l'heure prévue : le proche peut le rouvrir le lendemain matin. */
const SHARE_GRACE_MS = 12 * 3600_000;
/** Combien de jours à l'avance un proche voit les Moments prévus. */
const FRIENDS_HORIZON_DAYS = 14;

export const shareSchema = z.object({
  momentId: z.string().min(1).max(64),
  /** Heures ajoutées après la fin prévue du Moment (0 = à la fin). */
  extraHours: z.number().int().min(0).max(6).default(0),
});

const usernameSchema = z.object({ username: z.string().trim().min(1).max(40).transform((u) => u.replace(/^@/, "").toLowerCase()) });

async function circleMoment(viewerId: string, momentId: string) {
  const m = await prisma.moment.findUnique({
    where: { id: momentId },
    select: { id: true, hostId: true, status: true, startsAt: true, endsAt: true, memberships: { where: { userId: viewerId, status: "ACCEPTED" }, select: { id: true } } },
  });
  if (!m) throw new AppError("NOT_FOUND", "Moment introuvable.");
  if (m.hostId !== viewerId && m.memberships.length === 0) throw new AppError("FORBIDDEN", "Seuls l'hôte et les participants confirmés peuvent prévenir un proche.");
  if (m.status !== "PUBLISHED") throw new AppError("VALIDATION", "Ce Moment n'est pas publié.");
  if (momentEnd(m.startsAt, m.endsAt) < new Date()) throw new AppError("VALIDATION", "Ce Moment est terminé.");
  return m;
}

/** Crée un lien « Prévenir un proche ». Le jeton n'est renvoyé qu'une fois, ici. */
export async function createSafetyShare(viewerIn: Viewer | null, raw: unknown) {
  const viewer = requireActive(viewerIn);
  const { momentId, extraHours } = shareSchema.parse(raw ?? {});
  const m = await circleMoment(viewer.id, momentId);
  const recent = await prisma.safetyShare.count({ where: { ownerId: viewer.id, createdAt: { gt: new Date(Date.now() - 3600_000) } } });
  if (recent >= MAX_SHARES_PER_HOUR) throw new AppError("RATE_LIMITED", "Trop de liens créés. Réessaie dans un moment.");
  const token = randomBytes(24).toString("base64url");
  const untilAt = new Date(momentEnd(m.startsAt, m.endsAt).getTime() + extraHours * 3600_000);
  await prisma.safetyShare.create({ data: { tokenHash: hashSecret(token), ownerId: viewer.id, momentId: m.id, untilAt } });
  return { path: `/proche/${token}`, untilAt: untilAt.toISOString() };
}

export type SafetyShareView = {
  owner: PersonSummary;
  moment: {
    id: string;
    title: string;
    startsAt: string;
    endsAt: string;
    timezone: string;
    city: string;
    area: string;
    placeName: string;
    address: string | null;
    host: PersonSummary;
    people: PersonSummary[];
    cancelled: boolean;
  };
  untilAt: string;
  /** La personne connectée suit déjà les Moments de l'owner, ou vient de le faire avec ce lien. */
  following: boolean;
  /** Le lien a déjà servi à quelqu'un d'autre pour devenir proche. */
  acceptedByOther: boolean;
  isOwner: boolean;
};

/** Page publique du lien. null si le lien n'existe pas, est retiré ou a expiré (même réponse dans les trois cas). */
export async function getSafetyShare(token: string, viewer: Viewer | null): Promise<SafetyShareView | null> {
  if (!token || token.length > 64) return null;
  const s = await prisma.safetyShare.findUnique({
    where: { tokenHash: hashSecret(token) },
    include: { owner: { select: { ...personSelect, status: true } } },
  });
  if (!s || s.revokedAt || s.owner.status !== "ACTIVE" || s.untilAt.getTime() + SHARE_GRACE_MS < Date.now()) return null;
  const m = await prisma.moment.findUnique({
    where: { id: s.momentId },
    include: {
      host: { select: personSelect },
      memberships: { where: { status: "ACCEPTED", showOnMoment: true }, select: { user: { select: personSelect } }, orderBy: { respondedAt: "asc" }, take: 12 },
    },
  });
  if (!m) return null;
  const following = viewer ? (await prisma.closeFriend.count({ where: { ownerId: s.ownerId, friendId: viewer.id } })) > 0 : false;
  return {
    owner: toPerson(s.owner),
    moment: {
      id: m.id,
      title: m.title,
      startsAt: m.startsAt.toISOString(),
      endsAt: momentEnd(m.startsAt, m.endsAt).toISOString(),
      timezone: m.timezone,
      city: m.city,
      area: m.area,
      placeName: m.placeName,
      address: m.address,
      host: toPerson(m.host),
      people: m.memberships.map((x) => toPerson(x.user)).filter((p) => p.id !== s.ownerId),
      cancelled: m.status === "CANCELLED",
    },
    untilAt: s.untilAt.toISOString(),
    following,
    acceptedByOther: !!s.acceptedById && s.acceptedById !== viewer?.id,
    isOwner: viewer?.id === s.ownerId,
  };
}

/** La personne connectée qui a reçu le lien suit désormais les Moments de son proche. */
export async function acceptSafetyShare(viewerIn: Viewer | null, raw: unknown) {
  const viewer = requireActive(viewerIn);
  const { token } = z.object({ token: z.string().min(10).max(64) }).parse(raw ?? {});
  const s = await prisma.safetyShare.findUnique({ where: { tokenHash: hashSecret(token) } });
  if (!s || s.revokedAt || s.untilAt.getTime() + SHARE_GRACE_MS < Date.now()) throw new AppError("NOT_FOUND", "Ce lien n'est plus valable.");
  if (s.ownerId === viewer.id) throw new AppError("VALIDATION", "C'est ton propre lien.");
  if (s.acceptedById && s.acceptedById !== viewer.id) throw new AppError("FORBIDDEN", "Ce lien a déjà été utilisé par quelqu'un d'autre.");
  if (await isBlockedBetween(s.ownerId, viewer.id)) throw new AppError("FORBIDDEN", "Ce lien n'est plus valable.");
  await prisma.$transaction([
    prisma.closeFriend.upsert({
      where: { ownerId_friendId: { ownerId: s.ownerId, friendId: viewer.id } },
      create: { ownerId: s.ownerId, friendId: viewer.id },
      update: {},
    }),
    prisma.safetyShare.update({ where: { id: s.id }, data: { acceptedById: viewer.id, acceptedAt: s.acceptedAt ?? new Date() } }),
  ]);
  return { following: true };
}

/** Ajoute un proche par son pseudo : il verra les Moments que je vis. */
export async function addCloseFriend(viewerIn: Viewer | null, raw: unknown) {
  const viewer = requireActive(viewerIn);
  const { username } = usernameSchema.parse(raw ?? {});
  const target = await prisma.user.findUnique({ where: { username }, select: { id: true, status: true } });
  if (!target || target.status !== "ACTIVE") throw new AppError("NOT_FOUND", "Aucun membre avec ce pseudo.");
  if (target.id === viewer.id) throw new AppError("VALIDATION", "Tu ne peux pas t'ajouter toi-même.");
  if (await isBlockedBetween(viewer.id, target.id)) throw new AppError("NOT_FOUND", "Aucun membre avec ce pseudo.");
  const count = await prisma.closeFriend.count({ where: { ownerId: viewer.id } });
  if (count >= MAX_CLOSE_FRIENDS) throw new AppError("VALIDATION", `${MAX_CLOSE_FRIENDS} proches au maximum.`);
  await prisma.closeFriend.upsert({
    where: { ownerId_friendId: { ownerId: viewer.id, friendId: target.id } },
    create: { ownerId: viewer.id, friendId: target.id },
    update: {},
  });
  return { added: true };
}

/** Retire un proche (il ne voit plus mes Moments), ou arrête de suivre quelqu'un (« following »). */
export async function removeCloseFriend(viewerIn: Viewer | null, raw: unknown) {
  const viewer = requireActive(viewerIn);
  const { username, direction } = usernameSchema.extend({ direction: z.enum(["mine", "following"]).default("mine") }).parse(raw ?? {});
  const target = await prisma.user.findUnique({ where: { username }, select: { id: true } });
  if (!target) return { removed: false };
  const where = direction === "mine" ? { ownerId: viewer.id, friendId: target.id } : { ownerId: target.id, friendId: viewer.id };
  const r = await prisma.closeFriend.deleteMany({ where });
  return { removed: r.count > 0 };
}

export type FriendMoment = {
  friend: PersonSummary;
  moment: { id: string; title: string; startsAt: string; endsAt: string; timezone: string; city: string; area: string; placeName: string; host: PersonSummary; ongoing: boolean };
};

/** Page « Mes proches » : ceux qui voient mes Moments, ceux que je suis, et ce qu'ils vivent maintenant ou bientôt. */
export async function closeFriendsOverview(viewerIn: Viewer | null) {
  const viewer = requireActive(viewerIn);
  const blocked = await blockedUserIds(viewer.id);
  const mine = await prisma.closeFriend.findMany({ where: { ownerId: viewer.id }, include: { friend: { select: { ...personSelect, status: true } } }, orderBy: { createdAt: "desc" } });
  const following = await prisma.closeFriend.findMany({ where: { friendId: viewer.id }, include: { owner: { select: { ...personSelect, status: true } } }, orderBy: { createdAt: "desc" } });
  const owners = following.filter((f) => f.owner.status === "ACTIVE" && !blocked.includes(f.ownerId));
  const ownerIds = owners.map((f) => f.ownerId);
  const now = new Date();
  const moments: FriendMoment[] = [];
  if (ownerIds.length) {
    const rows = await prisma.moment.findMany({
      where: {
        status: "PUBLISHED",
        // Jamais les Moments 18+ : ils restent dans le cercle du Moment.
        isAdult: false,
        // Seulement les Moments visibles dans le feed : un Moment sur invitation ou privé reste entre ses participants
        // (pour ceux-là, « Prévenir un proche » envoie un lien choisi au cas par cas).
        visibility: { in: ["PUBLIC", "REQUEST"] },
        startsAt: { gt: new Date(now.getTime() - 24 * 3600_000), lt: new Date(now.getTime() + FRIENDS_HORIZON_DAYS * 86400_000) },
        OR: [{ hostId: { in: ownerIds } }, { memberships: { some: { userId: { in: ownerIds }, status: "ACCEPTED" } } }],
      },
      include: { host: { select: personSelect }, memberships: { where: { userId: { in: ownerIds }, status: "ACCEPTED" }, select: { userId: true } } },
      orderBy: { startsAt: "asc" },
      take: 60,
    });
    const byId = new Map(owners.map((f) => [f.ownerId, toPerson(f.owner)]));
    for (const m of rows) {
      const end = momentEnd(m.startsAt, m.endsAt);
      if (end < now) continue;
      const who = new Set([m.hostId, ...m.memberships.map((x) => x.userId)].filter((id) => byId.has(id)));
      for (const id of who) {
        moments.push({
          friend: byId.get(id)!,
          moment: {
            id: m.id, title: m.title, startsAt: m.startsAt.toISOString(), endsAt: end.toISOString(), timezone: m.timezone,
            city: m.city, area: m.area, placeName: m.placeName, host: toPerson(m.host), ongoing: m.startsAt <= now,
          },
        });
      }
    }
  }
  return {
    mine: mine.filter((f) => f.friend.status === "ACTIVE").map((f) => toPerson(f.friend)),
    following: owners.map((f) => toPerson(f.owner)),
    moments,
  };
}
