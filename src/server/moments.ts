import { likedCategoriesOf, tasteFilter } from "./tastes";
import type { Moment, MomentMembership, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { requireActive, requireCertified, requireVerified, type Viewer } from "@/lib/auth";
import { isKnownMinor } from "@/lib/age";
import { ADULT_CATEGORY, productConfig } from "@/config/product";
import { cancelMomentSchema, feedQuerySchema, momentInputSchema, type FeedQuery } from "@/lib/validation";
import { momentEnd, utcToZonedLocal, zonedLocalToUtc } from "@/lib/time";
import { canSeeCircle, circleData, circleWhere, FIRST_HOURS } from "./follows";
import { blockedUserIds, isBlockedBetween } from "./safety";
import { deleteUserMedia } from "./storage";
import { notifyMany } from "./notifications";
import { momentPhase, personSelect, toCard, toPerson } from "./mappers";
import { rankContext, scoreMoment } from "./recommend";
import { withRequesterInfo } from "./requesters";
import type { FeedPage, MemberRow, MomentCardDTO, MomentDetailDTO } from "./types";
import { refreshPremium, requireTier } from "./billing";
import { recordView } from "./black";
import { premiumPlan } from "@/lib/premium";
import { approxLocation, boundingBox, haversineKm, parseNear } from "@/lib/geo";

const cardInclude = {
  host: { select: personSelect },
  memberships: {
    where: { status: "ACCEPTED" as const },
    orderBy: { respondedAt: "asc" as const },
    take: 8,
    select: { status: true, showOnMoment: true, user: { select: personSelect } },
  },
} satisfies Prisma.MomentInclude;

/** Nombre de places confirmées par Moment. */
export async function acceptedCounts(momentIds: string[]): Promise<Map<string, number>> {
  if (momentIds.length === 0) return new Map();
  const rows = await prisma.momentMembership.groupBy({
    by: ["momentId"],
    where: { momentId: { in: momentIds }, status: "ACCEPTED" },
    _count: { _all: true },
  });
  return new Map(rows.map((r) => [r.momentId, r._count._all]));
}

async function viewerMemberships(viewerId: string | null, momentIds: string[]) {
  if (!viewerId || momentIds.length === 0) return new Map<string, MomentMembership>();
  const rows = await prisma.momentMembership.findMany({ where: { userId: viewerId, momentId: { in: momentIds } } });
  return new Map(rows.map((r) => [r.momentId, r]));
}

export async function toCards(moments: (Moment & Prisma.MomentGetPayload<{ include: typeof cardInclude }>)[], viewerId: string | null) {
  const ids = moments.map((m) => m.id);
  const counts = await acceptedCounts(ids);
  const mine = await viewerMemberships(viewerId, ids);
  return moments.map((m) => toCard(m, counts.get(m.id) ?? 0, viewerId, mine.get(m.id) ?? null));
}

// ——— Feed ———

/**
 * Moments 18+ (« Club & nuit ») : affichés par défaut aux adultes (la case « J'ai 18 ans ou plus » de
 * l'inscription vaut déclaration), masquables à tout moment, et jamais montrés à un compte dont la date
 * de naissance dit qu'il est mineur.
 */
export function canSeeAdult(viewer: (Pick<Viewer, "showAdult"> & { birthDate?: Date | null }) | null): boolean {
  if (!viewer || !productConfig.features.adultSpace || !viewer.showAdult) return false;
  return !isKnownMinor(viewer.birthDate);
}


function encodeCursor(date: Date, id: string) {
  return Buffer.from(`${date.toISOString()}|${id}`).toString("base64url");
}
function decodeCursor(cursor: string): { date: Date; id: string } | null {
  try {
    const [iso, id] = Buffer.from(cursor, "base64url").toString().split("|");
    const date = new Date(iso);
    if (!id || Number.isNaN(date.getTime())) return null;
    return { date, id };
  } catch {
    return null;
  }
}

function dayStart(local: Date, tz: string, addDays = 0) {
  const d = new Date(local.getTime() + addDays * 86400_000);
  const ymd = utcToZonedLocal(d, tz).slice(0, 10);
  return zonedLocalToUtc(`${ymd}T00:00`, tz);
}

/** Valeur du filtre ville quand on choisit explicitement « Toutes les villes ». */
export const ALL_CITIES = "toutes";

/** Bornes de date pour les raccourcis « maintenant », « ce soir », « aujourd'hui », « demain », « ce week-end », « plus tard », « 7 jours ». */
export function whenRange(when: FeedQuery["when"], now = new Date(), tz = productConfig.defaultTimezone) {
  if (!when) return null;
  // « Aujourd'hui » et « 7 jours » partent du début de la journée : les Moments en cours restent visibles
  // (le feed coupe de toute façon ceux commencés il y a plus de 3 h).
  // « Maintenant » : en cours ou qui commence dans les 3 prochaines heures.
  if (when === "now") return { gte: new Date(now.getTime() - 3 * 3600_000), lt: new Date(now.getTime() + 3 * 3600_000) };
  // « Ce soir » : de 17 h à 4 h du matin (et ce qui a commencé il y a moins de 3 h).
  if (when === "tonight") {
    const evening = new Date(dayStart(now, tz, 0).getTime() + 17 * 3600_000);
    return { gte: new Date(Math.max(evening.getTime(), now.getTime() - 3 * 3600_000)), lt: new Date(dayStart(now, tz, 1).getTime() + 4 * 3600_000) };
  }
  if (when === "today") return { gte: dayStart(now, tz, 0), lt: dayStart(now, tz, 1) };
  if (when === "tomorrow") return { gte: dayStart(now, tz, 1), lt: dayStart(now, tz, 2) };
  if (when === "week") return { gte: dayStart(now, tz, 0), lt: dayStart(now, tz, 8) };
  // « Plus tard » : à partir d'après-demain.
  if (when === "later") return { gte: dayStart(now, tz, 2), lt: new Date(now.getTime() + 400 * 86400_000) };
  // week-end : du vendredi 18 h au dimanche soir (dans le fuseau par défaut)
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(now);
  const idx = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(weekday);
  const daysToFri = idx === 0 ? -2 : idx === 6 ? -1 : 5 - idx;
  const friday = dayStart(now, tz, daysToFri);
  const start = new Date(Math.max(now.getTime(), friday.getTime() + 18 * 3600_000));
  return { gte: start, lt: dayStart(now, tz, daysToFri + 3) };
}

/**
 * Feed déterministe et explicable : Moments publiés, visibles dans le feed (Ouvert / Sur demande),
 * pas encore terminés, triés par date de début (ou par publication récente).
 * Les Moments complets restent visibles avec la mention « Complet ».
 */
export async function getFeed(viewer: Viewer | null, rawQuery: unknown): Promise<FeedPage> {
  const q = feedQuerySchema.parse(rawQuery ?? {});
  const now = new Date();
  const limit = q.limit ?? productConfig.limits.feedPageSize;
  const sort = q.sort ?? productConfig.defaultSort;
  const blocked = await blockedUserIds(viewer?.id ?? null);

  const range = whenRange(q.when, now);
  // Un Moment en cours (commencé il y a moins de 3 h) reste visible.
  const minStart = new Date(now.getTime() - 3 * 3600_000);
  const startsAt: Prisma.DateTimeFilter = range
    ? { gte: range.gte < minStart ? minStart : range.gte, lt: range.lt }
    : { gte: q.from ? zonedLocalToUtc(`${q.from}T00:00`, productConfig.defaultTimezone) : minStart };

  const where: Prisma.MomentWhereInput = {
    status: "PUBLISHED",
    visibility: { in: ["PUBLIC", "REQUEST"] },
    startsAt,
    host: { status: "ACTIVE" },
    ...(canSeeAdult(viewer) ? {} : { isAdult: false }),
    ...(blocked.length ? { hostId: { notIn: blocked } } : {}),
    ...(q.city && q.city !== ALL_CITIES ? { city: { equals: q.city, mode: "insensitive" } } : {}),
    ...(q.category ? { category: q.category } : {}),
    // « Mes gens d'abord » / « Seulement mes gens » : réservé aux gens que l'hôte suit.
    AND: [circleWhere(viewer?.id ?? null, now)],
  };
  // Selon les goûts choisis à l'inscription : on ne montre que ces types de Moments (sauf filtre explicite).
  if (!q.category && viewer && !q.all) {
    const only = tasteFilter(await likedCategoriesOf(viewer), canSeeAdult(viewer));
    if (only) where.category = { in: only };
  }
  // « Autour de moi » : rectangle en base, puis distance exacte.
  const near = parseNear(q.near);
  const km = q.km ?? 5;
  if (near) Object.assign(where, boundingBox(near, km));
  const distOf = (m: { lat: number | null; lng: number | null }) =>
    near && m.lat !== null && m.lng !== null ? Math.round(haversineKm(near, { lat: m.lat, lng: m.lng }) * 10) / 10 : null;
  const inRadius = (m: { lat: number | null; lng: number | null }) => !near || (distOf(m) ?? Infinity) <= km;

  if (sort === "best") {
    // « Pour toi » : on classe une fenêtre de Moments à venir, puis on pagine par position.
    const offset = q.cursor?.startsWith("o") ? Math.max(0, parseInt(q.cursor.slice(1), 10) || 0) : 0;
    const pool = await prisma.moment.findMany({ where, include: cardInclude, orderBy: [{ startsAt: "asc" }, { id: "asc" }], take: 150 });
    const counts = await acceptedCounts(pool.map((m) => m.id));
    const ctx = await rankContext(viewer, pool.map((m) => m.hostId));
    const ranked = pool
      .filter((m) => momentPhase(m, now) !== "ended" && inRadius(m))
      .map((m) => {
        const s = scoreMoment(m, counts.get(m.id) ?? 0, ctx, now);
        // Boost Upclose+ : en tête du feed de la ville tant qu'il dure.
        if (m.boostedUntil && m.boostedUntil > now) s.score += 8;
        return { m, s };
      })
      .sort((a, b) => b.s.score - a.s.score || a.m.startsAt.getTime() - b.m.startsAt.getTime());
    const slice = ranked.slice(offset, offset + limit);
    const mine = await viewerMemberships(viewer?.id ?? null, slice.map((x) => x.m.id));
    const items = slice.map(({ m, s }) => {
      const rep = ctx.reps.get(m.hostId);
      const card = toCard(m, counts.get(m.id) ?? 0, viewer?.id ?? null, mine.get(m.id) ?? null);
      return { ...card, distanceKm: distOf(m), reasons: viewer ? s.reasons : [], hostRating: rep && (rep.hostAvg ?? rep.avg) !== null ? { avg: (rep.hostAvg ?? rep.avg)!, count: rep.hostAvg !== null ? rep.hostCount : rep.count } : null };
    });
    return { items, nextCursor: offset + limit < ranked.length ? `o${offset + limit}` : null, source: "database" };
  }

  const cursor = q.cursor ? decodeCursor(q.cursor) : null;
  const sortField = sort === "recent" ? "publishedAt" : "startsAt";
  if (cursor) {
    const cmp = sort === "recent" ? "lt" : "gt";
    where.AND = [
      circleWhere(viewer?.id ?? null, now),
      {
        OR: [
          { [sortField]: { [cmp]: cursor.date } },
          { [sortField]: cursor.date, id: { [cmp]: cursor.id } },
        ],
      },
    ];
  }

  const dir = sort === "recent" ? "desc" : "asc";
  const rows = await prisma.moment.findMany({
    where,
    include: cardInclude,
    orderBy: [{ [sortField]: dir }, { id: dir }],
    take: limit + 1,
  });
  // Les Moments terminés (heure de fin passée) sortent du feed.
  const page = rows.slice(0, limit);
  const byId = new Map(page.map((m) => [m.id, m]));
  const items = (await toCards(page, viewer?.id ?? null))
    .filter((c) => c.phase !== "ended" && inRadius(byId.get(c.id)!))
    .map((c) => ({ ...c, distanceKm: distOf(byId.get(c.id)!) }));
  const last = page[page.length - 1];
  const lastDate = last ? (sort === "recent" ? last.publishedAt ?? last.createdAt : last.startsAt) : null;
  return {
    items,
    nextCursor: rows.length > limit && last && lastDate ? encodeCursor(lastDate, last.id) : null,
    source: "database",
  };
}

// ——— Détail et contrôle d'accès ———

/**
 * Règles de lecture d'un Moment :
 * - brouillon : hôte uniquement ;
 * - sur invitation : hôte + personnes ayant une invitation ou une participation ;
 * - privé : toute personne ayant le lien ;
 * - blocage dans un sens ou l'autre : introuvable ;
 * - l'adresse exacte n'est donnée qu'à l'hôte et aux participants acceptés si l'hôte l'a choisi.
 */
export async function getMomentDetail(viewer: Viewer | null, id: string): Promise<MomentDetailDTO> {
  const m = await prisma.moment.findUnique({ where: { id }, include: { ...cardInclude, host: { select: { ...personSelect, status: true } } } });
  if (!m) throw new AppError("NOT_FOUND", "Ce Moment n'existe pas ou a été supprimé.");
  const viewerId = viewer?.id ?? null;
  const isHost = viewerId === m.hostId;
  const membership = viewerId
    ? await prisma.momentMembership.findUnique({ where: { momentId_userId: { momentId: id, userId: viewerId } } })
    : null;

  if (!isHost) {
    if (m.status === "DRAFT") throw new AppError("NOT_FOUND", "Ce Moment n'existe pas ou a été supprimé.");
    if (m.host.status !== "ACTIVE") throw new AppError("NOT_FOUND", "Ce Moment n'est plus disponible.");
    if (viewerId && (await isBlockedBetween(viewerId, m.hostId))) {
      throw new AppError("NOT_FOUND", "Ce Moment n'existe pas ou a été supprimé.");
    }
    if (m.visibility === "INVITE_ONLY" && !membership) {
      throw new AppError("FORBIDDEN", "Ce Moment est sur invitation uniquement.");
    }
    if (!membership && !(await canSeeCircle(m, viewerId))) {
      throw new AppError("NOT_FOUND", "Ce Moment n'existe pas ou a été supprimé.");
    }
    if (m.isAdult && !canSeeAdult(viewer) && !membership) {
      throw new AppError("ADULT_ONLY", "Ce Moment est réservé aux 18+. Active « Afficher les Moments 18+ » dans ton profil pour le voir.");
    }
  }

  if (!isHost) await recordView(viewer, m.hostId, id);
  const counts = await acceptedCounts([id]);
  const pendingCount = isHost ? await prisma.momentMembership.count({ where: { momentId: id, status: "PENDING", kind: "REQUEST" } }) : 0;
  const card = toCard(m, counts.get(id) ?? 0, viewerId, membership);
  // Visiteur non connecté (lien partagé) : jamais d'adresse exacte ni de participants.
  const canSeeAddress = !!viewerId && (!m.addressMembersOnly || isHost || membership?.status === "ACCEPTED");

  let members: MemberRow[] | null = null;
  if (isHost) {
    const rows = await prisma.momentMembership.findMany({
      where: { momentId: id },
      orderBy: [{ status: "asc" }, { createdAt: "asc" }],
      include: { user: { select: personSelect } },
    });
    members = await withRequesterInfo(rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      status: r.status,
      message: r.message,
      createdAt: r.createdAt.toISOString(),
      user: toPerson(r.user),
    })));
  }

  const attendees =
    viewerId && (m.showAttendees || isHost)
      ? (
          await prisma.momentMembership.findMany({
            where: { momentId: id, status: "ACCEPTED", ...(isHost ? {} : { showOnMoment: true }) },
            include: { user: { select: personSelect } },
            orderBy: { respondedAt: "asc" },
          })
        ).map((r) => toPerson(r.user))
      : [];

  return {
    ...card,
    address: canSeeAddress ? m.address : null,
    addressHidden: !!m.address && !canSeeAddress,
    addressMembersOnly: m.addressMembersOnly,
    showAttendees: m.showAttendees,
    cancelReason: m.cancelReason,
    attendees,
    members,
    pendingCount,
    boostedUntil: isHost && m.boostedUntil && m.boostedUntil > new Date() ? m.boostedUntil.toISOString() : null,
  };
}

// ——— Création / édition ———

function toMomentData(input: ReturnType<typeof momentInputSchema.parse>, viewer: Viewer) {
  const isAdult = input.category === ADULT_CATEGORY;
  if (isAdult && !canSeeAdult(viewer)) {
    throw new AppError("ADULT_ONLY", "Active « Afficher les Moments 18+ » dans ton profil pour créer ce type de Moment.", {
      category: "Active d'abord « Afficher les Moments 18+ » dans ton profil.",
    });
  }
  if (isAdult && input.visibility === "PUBLIC") {
    throw new AppError("VALIDATION", "Un Moment adulte se fait sur demande ou sur invitation : tu choisis chaque personne.", {
      visibility: "Choisis « Sur demande » ou « Sur invitation ».",
    });
  }
  const startsAt = zonedLocalToUtc(input.startsAtLocal, input.timezone);
  const endsAt = input.endsAtLocal ? zonedLocalToUtc(input.endsAtLocal, input.timezone) : null;
  if (Number.isNaN(startsAt.getTime())) throw new AppError("VALIDATION", "Date invalide.", { startsAtLocal: "Date invalide." });
  if (endsAt && endsAt <= startsAt) {
    throw new AppError("VALIDATION", "La fin doit être après le début.", { endsAtLocal: "La fin doit être après le début." });
  }
  return {
    title: input.title,
    description: input.description,
    category: input.category,
    vibeTags: [...new Set(input.vibeTags.map((t) => t.toLowerCase()))],
    mediaType: input.mediaType,
    mediaUrl: input.mediaType === "TEXT" ? null : input.mediaUrl ?? null,
    posterUrl: input.mediaType === "VIDEO" ? input.posterUrl ?? null : null,
    textTheme: input.textTheme ?? "dusk",
    city: input.city,
    area: input.area,
    placeName: input.placeName,
    address: input.address || null,
    ...(() => {
      // Le point choisi dans les suggestions, s'il est bien dans la ville ; sinon une position approximative.
      const approx = approxLocation(input.city, input.area, input.placeName);
      const picked = typeof input.lat === "number" && typeof input.lng === "number" ? { lat: input.lat, lng: input.lng } : null;
      const center = approxLocation(input.city);
      const pos = picked && (!center || haversineKm(center, picked) <= 60) ? picked : approx;
      return { lat: pos?.lat ?? null, lng: pos?.lng ?? null };
    })(),
    addressMembersOnly: input.addressMembersOnly,
    blackOnly: input.blackOnly,
    startsAt,
    endsAt,
    timezone: input.timezone,
    capacity: input.capacity,
    visibility: input.visibility,
    // Espace adulte : participants jamais affichés publiquement.
    showAttendees: isAdult ? false : input.showAttendees,
    isAdult,
  };
}

/** Offre gratuite : quelques Moments à venir publiés en même temps ; Upclose+ : illimité. */
async function assertCanPublish(viewer: Viewer, exceptId?: string) {
  const active = await prisma.moment.count({
    where: { hostId: viewer.id, status: "PUBLISHED", startsAt: { gt: new Date() }, ...(exceptId ? { id: { not: exceptId } } : {}) },
  });
  if (active < premiumPlan.freeActiveMoments) return;
  if (await refreshPremium(viewer)) return;
  throw new AppError(
    "PREMIUM_REQUIRED",
    `Avec l'offre gratuite, tu peux avoir ${premiumPlan.freeActiveMoments} Moments à venir en même temps. Passe à Upclose+ pour en publier autant que tu veux.`,
  );
}

export async function createMoment(viewerIn: Viewer | null, raw: unknown) {
  const viewer = requireVerified(viewerIn);
  const input = momentInputSchema.parse(raw);
  if (input.blackOnly) await requireTier(viewer, "black", "Les Moments réservés Black se créent avec Upclose Black.");
  const data = toMomentData(input, viewer);
  if (input.publish && data.startsAt < new Date()) {
    throw new AppError("VALIDATION", "Choisis une date à venir.", { startsAtLocal: "Choisis une date à venir." });
  }
  if (input.publish) {
    requireCertified(viewer);
    await assertCanPublish(viewer);
  }
  const circle = await circleData(viewer.id, input.circle, input.circleGroupId);
  const m = await prisma.moment.create({
    data: {
      ...data,
      ...circle,
      hostId: viewer.id,
      status: input.publish ? "PUBLISHED" : "DRAFT",
      publishedAt: input.publish ? new Date() : null,
    },
  });
  return { id: m.id, status: m.status };
}

async function loadOwnMoment(viewer: Viewer, id: string) {
  const m = await prisma.moment.findUnique({ where: { id } });
  if (!m) throw new AppError("NOT_FOUND", "Moment introuvable.");
  if (m.hostId !== viewer.id) throw new AppError("FORBIDDEN", "Seul l'hôte peut modifier ce Moment.");
  return m;
}

/** Données d'un Moment pour pré-remplir le formulaire d'édition (hôte uniquement). */
export async function getMomentForEdit(viewerIn: Viewer | null, id: string) {
  const viewer = requireActive(viewerIn);
  const m = await loadOwnMoment(viewer, id);
  return {
    id: m.id,
    status: m.status,
    title: m.title,
    description: m.description,
    category: m.category,
    vibeTags: m.vibeTags,
    mediaType: m.mediaType,
    mediaUrl: m.mediaUrl,
    posterUrl: m.posterUrl,
    textTheme: m.textTheme,
    city: m.city,
    area: m.area,
    placeName: m.placeName,
    address: m.address,
    addressMembersOnly: m.addressMembersOnly,
    startsAtLocal: utcToZonedLocal(m.startsAt, m.timezone),
    endsAtLocal: m.endsAt ? utcToZonedLocal(m.endsAt, m.timezone) : "",
    timezone: m.timezone,
    capacity: m.capacity,
    visibility: m.visibility,
    showAttendees: m.showAttendees,
    blackOnly: m.blackOnly,
  };
}

export async function updateMoment(viewerIn: Viewer | null, id: string, raw: unknown) {
  const viewer = requireActive(viewerIn);
  const input = momentInputSchema.parse(raw);
  if (input.blackOnly) await requireTier(viewer, "black", "Les Moments réservés Black se créent avec Upclose Black.");
  const data = toMomentData(input, viewer);

  // Hors transaction : une seule connexion à la base en production.
  const current = await prisma.moment.findUnique({ where: { id }, select: { status: true, hostId: true } });
  // « Mes gens d'abord » se choisit tant que le Moment est un brouillon ; la priorité démarre à la publication.
  const circle = current?.status === "DRAFT" && current.hostId === viewer.id ? await circleData(viewer.id, input.circle, input.circleGroupId) : {};
  if (input.publish && current?.status === "DRAFT" && current.hostId === viewer.id) {
    requireCertified(viewer);
    await assertCanPublish(viewer, id);
  }
  const replacedMedia: string[] = [];
  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Moment" WHERE id = ${id} FOR UPDATE`;
    const m = await tx.moment.findUnique({ where: { id } });
    if (!m) throw new AppError("NOT_FOUND", "Moment introuvable.");
    if (m.hostId !== viewer.id) throw new AppError("FORBIDDEN", "Seul l'hôte peut modifier ce Moment.");
    if (m.status === "CANCELLED") throw new AppError("MOMENT_NOT_OPEN", "Un Moment annulé ne peut plus être modifié.");
    if (momentPhase(m) === "ended") throw new AppError("MOMENT_NOT_OPEN", "Ce Moment est terminé.");

    const accepted = await tx.momentMembership.count({ where: { momentId: id, status: "ACCEPTED" } });
    if (data.capacity < accepted) {
      throw new AppError("VALIDATION", `${accepted} places sont déjà confirmées : la capacité ne peut pas descendre en dessous.`, {
        capacity: `Minimum ${accepted}.`,
      });
    }
    const publishNow = input.publish && m.status === "DRAFT";
    if ((publishNow || m.status === "PUBLISHED") && data.startsAt < new Date() && data.startsAt.getTime() !== m.startsAt.getTime()) {
      throw new AppError("VALIDATION", "Choisis une date à venir.", { startsAtLocal: "Choisis une date à venir." });
    }
    const updated = await tx.moment.update({
      where: { id },
      data: {
        ...data,
        ...circle,
        ...(publishNow ? { status: "PUBLISHED", publishedAt: new Date() } : {}),
      },
    });

    // Prévenir les participants confirmés d'un changement d'horaire ou de lieu.
    const changedKeyInfo =
      m.status === "PUBLISHED" &&
      (m.startsAt.getTime() !== updated.startsAt.getTime() ||
        m.address !== updated.address ||
        m.placeName !== updated.placeName ||
        m.city !== updated.city);
    if (changedKeyInfo) {
      const members = await tx.momentMembership.findMany({
        where: { momentId: id, status: { in: ["ACCEPTED", "PENDING"] } },
        select: { userId: true },
      });
      await notifyMany(
        tx,
        members.map((x) => x.userId),
        { type: "MOMENT_UPDATED", momentId: id, actorId: viewer.id, body: `L'horaire ou le lieu de « ${updated.title} » a changé.` },
      );
    }
    if (m.mediaUrl && m.mediaUrl !== updated.mediaUrl) replacedMedia.push(m.mediaUrl);
    if (m.posterUrl && m.posterUrl !== updated.posterUrl) replacedMedia.push(m.posterUrl);
    return { id: updated.id, status: updated.status };
  });
  // Après validation de la transaction seulement : l'ancien visuel n'est plus référencé.
  for (const url of replacedMedia) await deleteUserMedia(url, viewer.id);
  return result;
}

export async function publishMoment(viewerIn: Viewer | null, id: string) {
  const viewer = requireCertified(viewerIn);
  const m = await loadOwnMoment(viewer, id);
  if (m.status !== "DRAFT") throw new AppError("CONFLICT", "Ce Moment est déjà publié ou annulé.");
  if (m.startsAt < new Date()) throw new AppError("VALIDATION", "La date de ce brouillon est passée : modifie-la avant de publier.");
  await assertCanPublish(viewer, id);
  const now = new Date();
  // La priorité « mes gens d'abord » compte à partir de la publication, pas du brouillon.
  const restart = m.circle === "FIRST" ? { circleUntil: new Date(now.getTime() + FIRST_HOURS * 3600_000) } : {};
  await prisma.moment.update({ where: { id }, data: { status: "PUBLISHED", publishedAt: now, ...restart } });
  return { id, status: "PUBLISHED" as const };
}

/** Annulation par l'hôte : demandes en attente annulées, participants et invités prévenus. */
export async function cancelMoment(viewerIn: Viewer | null, id: string, raw: unknown) {
  const viewer = requireActive(viewerIn);
  const { reason } = cancelMomentSchema.parse(raw ?? {});
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Moment" WHERE id = ${id} FOR UPDATE`;
    const m = await tx.moment.findUnique({ where: { id } });
    if (!m) throw new AppError("NOT_FOUND", "Moment introuvable.");
    if (m.hostId !== viewer.id) throw new AppError("FORBIDDEN", "Seul l'hôte peut annuler ce Moment.");
    if (m.status === "CANCELLED") throw new AppError("CONFLICT", "Ce Moment est déjà annulé.");
    if (momentEnd(m.startsAt, m.endsAt) < new Date()) throw new AppError("MOMENT_NOT_OPEN", "Ce Moment est terminé.");

    const toNotify = await tx.momentMembership.findMany({
      where: { momentId: id, status: { in: ["ACCEPTED", "PENDING"] } },
      select: { userId: true },
    });
    await tx.momentMembership.updateMany({
      where: { momentId: id, status: "PENDING" },
      data: { status: "CANCELLED", respondedAt: new Date() },
    });
    await tx.moment.update({
      where: { id },
      data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: reason || null },
    });
    await notifyMany(
      tx,
      toNotify.map((x) => x.userId),
      {
        type: "MOMENT_CANCELLED",
        momentId: id,
        actorId: viewer.id,
        body: `« ${m.title} » a été annulé par l'hôte.${reason ? ` Motif : ${reason}` : ""}`,
      },
    );
    return { id, status: "CANCELLED" as const };
  });
}

// ——— Listes pour le profil ———

export async function hostedMoments(viewer: Viewer | null, hostId: string): Promise<MomentCardDTO[]> {
  const isSelf = viewer?.id === hostId;
  const rows = await prisma.moment.findMany({
    where: {
      hostId,
      ...(isSelf ? {} : { status: "PUBLISHED", visibility: { in: ["PUBLIC", "REQUEST"] }, ...(canSeeAdult(viewer) ? {} : { isAdult: false }), AND: [circleWhere(viewer?.id ?? null)] }),
    },
    include: cardInclude,
    orderBy: { startsAt: "desc" },
    take: 50,
  });
  return toCards(rows, viewer?.id ?? null);
}

/** Moments auxquels une personne a participé (place confirmée). */
export async function attendedMoments(viewer: Viewer | null, userId: string): Promise<MomentCardDTO[]> {
  const isSelf = viewer?.id === userId;
  const rows = await prisma.moment.findMany({
    where: {
      memberships: { some: { userId, status: "ACCEPTED", ...(isSelf ? {} : { showOnMoment: true }) } },
      // Participation à un Moment adulte : jamais montrée sur le profil aux autres.
      ...(isSelf ? {} : { status: "PUBLISHED", visibility: { in: ["PUBLIC", "REQUEST"] }, isAdult: false, AND: [circleWhere(viewer?.id ?? null)] }),
    },
    include: cardInclude,
    orderBy: { startsAt: "desc" },
    take: 50,
  });
  return toCards(rows, viewer?.id ?? null);
}

export type HostedMomentRow = { id: string; title: string; startsAt: string; timezone: string; status: "DRAFT" | "PUBLISHED"; pending: number; accepted: number; capacity: number };

/** Moments que j'organise (à venir ou en cours, brouillons compris), avec les demandes en attente. */
export async function myHostedMoments(viewerIn: Viewer | null): Promise<HostedMomentRow[]> {
  const viewer = requireActive(viewerIn);
  const rows = await prisma.moment.findMany({
    where: { hostId: viewer.id, status: { in: ["DRAFT", "PUBLISHED"] }, startsAt: { gte: new Date(Date.now() - 3 * 3600_000) } },
    orderBy: { startsAt: "asc" },
    take: 30,
    select: {
      id: true, title: true, startsAt: true, timezone: true, status: true, capacity: true,
      memberships: { where: { status: { in: ["PENDING", "ACCEPTED"] } }, select: { status: true, kind: true } },
    },
  });
  return rows.map((m) => ({
    id: m.id,
    title: m.title,
    startsAt: m.startsAt.toISOString(),
    timezone: m.timezone,
    status: m.status as "DRAFT" | "PUBLISHED",
    pending: m.memberships.filter((x) => x.status === "PENDING" && x.kind === "REQUEST").length,
    accepted: m.memberships.filter((x) => x.status === "ACCEPTED").length,
    capacity: m.capacity,
  }));
}

/** « Tes gens » : les prochains Moments des personnes que je suis, en tête du feed. */
export async function followedMoments(viewer: Viewer | null, limit = 10): Promise<MomentCardDTO[]> {
  if (!viewer) return [];
  const now = new Date();
  const blocked = await blockedUserIds(viewer.id);
  const rows = await prisma.moment.findMany({
    where: {
      status: "PUBLISHED",
      visibility: { in: ["PUBLIC", "REQUEST"] },
      startsAt: { gte: new Date(now.getTime() - 3 * 3600_000) },
      host: { status: "ACTIVE", followers: { some: { followerId: viewer.id } } },
      ...(canSeeAdult(viewer) ? {} : { isAdult: false }),
      ...(blocked.length ? { hostId: { notIn: blocked } } : {}),
      AND: [circleWhere(viewer.id, now)],
    },
    include: cardInclude,
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    take: limit,
  });
  return (await toCards(rows, viewer.id)).filter((c) => c.phase !== "ended");
}
