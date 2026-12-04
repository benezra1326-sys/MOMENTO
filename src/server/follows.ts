import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { requireActive, type Viewer } from "@/lib/auth";
import { blockedUserIds, isBlockedBetween } from "./safety";
import { personSelect, toPerson } from "./mappers";
import type { PersonSummary } from "./types";

/**
 * Mes gens : on suit les personnes avec qui on a vécu un Moment (jamais un inconnu du feed).
 * - leurs Moments passent en tête du feed (« Tes gens ») ;
 * - à la création, on peut montrer un Moment à ses gens d'abord (FIRST, pendant FIRST_HOURS) ou seulement à eux (ONLY),
 *   à tous ou à un petit groupe ;
 * - c'est discret : la personne suivie n'est pas prévenue et ne voit pas qui la suit.
 */

export const FIRST_HOURS = 2;
const MAX_FOLLOWS = 300;
const MAX_GROUPS = 12;

/** Personne présente à un Moment : hôte ou participant accepté. */
const wasThere = (userId: string): Prisma.MomentWhereInput => ({
  OR: [{ hostId: userId }, { memberships: { some: { userId, status: "ACCEPTED" } } }],
});

/** Les deux personnes ont vécu au moins un Moment ensemble (commencé, non annulé). */
export async function sharedAMoment(a: string, b: string, now = new Date()) {
  const n = await prisma.moment.count({
    where: { status: "PUBLISHED", startsAt: { lt: now }, AND: [wasThere(a), wasThere(b)] },
  });
  return n > 0;
}

/**
 * Filtre des Moments « mes gens d'abord / seulement mes gens » pour une personne.
 * Un Moment réservé se voit par son hôte et par les gens que l'hôte suit (ou ceux de son groupe).
 */
export function circleWhere(viewerId: string | null, now = new Date()): Prisma.MomentWhereInput {
  const open: Prisma.MomentWhereInput[] = [{ circle: "ALL" }, { circle: "FIRST", circleUntil: { lte: now } }];
  if (!viewerId) return { OR: open };
  return {
    OR: [
      ...open,
      { hostId: viewerId },
      { circleGroupId: null, host: { following: { some: { followeeId: viewerId } } } },
      { circleGroup: { members: { some: { userId: viewerId } } } },
    ],
  };
}

/** Même règle, pour un Moment déjà chargé (fiche, demande pour rejoindre). */
export async function canSeeCircle(
  m: { hostId: string; circle: "ALL" | "FIRST" | "ONLY"; circleUntil: Date | null; circleGroupId: string | null },
  viewerId: string | null,
  now = new Date(),
) {
  if (m.circle === "ALL" || (m.circle === "FIRST" && m.circleUntil && m.circleUntil <= now)) return true;
  if (!viewerId) return false;
  if (viewerId === m.hostId) return true;
  if (m.circleGroupId) {
    return !!(await prisma.followGroupMember.findUnique({ where: { groupId_userId: { groupId: m.circleGroupId, userId: viewerId } } }));
  }
  return !!(await prisma.follow.findUnique({ where: { followerId_followeeId: { followerId: m.hostId, followeeId: viewerId } } }));
}

async function targetUser(username: string) {
  const u = await prisma.user.findFirst({ where: { username: username.replace(/^@/, "").toLowerCase(), status: "ACTIVE" }, select: { id: true } });
  if (!u) throw new AppError("NOT_FOUND", "Profil introuvable.");
  return u;
}

export const followSchema = z.object({ username: z.string().trim().min(1).max(40) });

export async function follow(viewerIn: Viewer | null, raw: unknown) {
  const viewer = requireActive(viewerIn);
  const { username } = followSchema.parse(raw ?? {});
  const u = await targetUser(username);
  if (u.id === viewer.id) throw new AppError("VALIDATION", "Tu ne peux pas te suivre toi-même.");
  if (await isBlockedBetween(viewer.id, u.id)) throw new AppError("NOT_FOUND", "Profil introuvable.");
  if (!(await sharedAMoment(viewer.id, u.id))) {
    throw new AppError("FORBIDDEN", "Tu peux suivre une personne après avoir vécu un Moment avec elle.");
  }
  if ((await prisma.follow.count({ where: { followerId: viewer.id } })) >= MAX_FOLLOWS) {
    throw new AppError("VALIDATION", `Tu suis déjà ${MAX_FOLLOWS} personnes.`);
  }
  await prisma.follow.upsert({
    where: { followerId_followeeId: { followerId: viewer.id, followeeId: u.id } },
    create: { followerId: viewer.id, followeeId: u.id },
    update: {},
  });
  return { following: true };
}

export async function unfollow(viewerIn: Viewer | null, raw: unknown) {
  const viewer = requireActive(viewerIn);
  const { username } = followSchema.parse(raw ?? {});
  const u = await targetUser(username);
  await prisma.follow.deleteMany({ where: { followerId: viewer.id, followeeId: u.id } });
  // On le retire aussi de mes groupes.
  await prisma.followGroupMember.deleteMany({ where: { userId: u.id, group: { ownerId: viewer.id } } });
  return { following: false };
}

/** Pour un profil : est-ce que je suis cette personne, et est-ce que je peux la suivre. */
export async function followState(viewer: Viewer | null, userId: string) {
  if (!viewer || viewer.id === userId) return null;
  const f = await prisma.follow.findUnique({ where: { followerId_followeeId: { followerId: viewer.id, followeeId: userId } } });
  if (f) return { following: true, canFollow: true };
  return { following: false, canFollow: await sharedAMoment(viewer.id, userId) };
}

export type MomentPeople = { person: PersonSummary; following: boolean }[];

/** Les gens présents à un Moment que j'ai vécu, avec « Suivre » (écran après la note). */
export async function peopleOfMoment(viewerIn: Viewer | null, momentId: string): Promise<MomentPeople> {
  const viewer = requireActive(viewerIn);
  const m = await prisma.moment.findUnique({
    where: { id: momentId },
    select: {
      hostId: true,
      host: { select: personSelect },
      memberships: { where: { status: "ACCEPTED" }, select: { userId: true, user: { select: personSelect } } },
    },
  });
  if (!m) throw new AppError("NOT_FOUND", "Moment introuvable.");
  const present = [{ id: m.hostId, user: m.host }, ...m.memberships.map((x) => ({ id: x.userId, user: x.user }))];
  if (!present.some((p) => p.id === viewer.id)) throw new AppError("FORBIDDEN", "Tu n'étais pas à ce Moment.");
  const blocked = new Set(await blockedUserIds(viewer.id));
  const others = present.filter((p) => p.id !== viewer.id && !blocked.has(p.id));
  const follows = await prisma.follow.findMany({ where: { followerId: viewer.id, followeeId: { in: others.map((p) => p.id) } }, select: { followeeId: true } });
  const set = new Set(follows.map((f) => f.followeeId));
  return others.map((p) => ({ person: toPerson(p.user), following: set.has(p.id) }));
}

export type MyPeople = {
  people: { person: PersonSummary; groupIds: string[] }[];
  groups: { id: string; name: string; count: number }[];
};

/** Mes gens et mes groupes. */
export async function myPeople(viewer: Viewer | null): Promise<MyPeople> {
  if (!viewer) return { people: [], groups: [] };
  const [rows, groups] = [
    await prisma.follow.findMany({
      where: { followerId: viewer.id, followee: { status: "ACTIVE" } },
      select: { followee: { select: { ...personSelect, inFollowGroups: { where: { group: { ownerId: viewer.id } }, select: { groupId: true } } } } },
      orderBy: { createdAt: "desc" },
    }),
    await prisma.followGroup.findMany({ where: { ownerId: viewer.id }, select: { id: true, name: true, _count: { select: { members: true } } }, orderBy: { createdAt: "asc" } }),
  ];
  return {
    people: rows.map((r) => ({ person: toPerson(r.followee), groupIds: r.followee.inFollowGroups.map((g) => g.groupId) })),
    groups: groups.map((g) => ({ id: g.id, name: g.name, count: g._count.members })),
  };
}

export const groupSchema = z.object({
  name: z.string().trim().min(1, "Donne un nom au groupe.").max(30, "30 caractères maximum."),
  usernames: z.array(z.string().trim().min(1).max(40)).max(MAX_FOLLOWS).default([]),
});

/** Les membres d'un groupe sont forcément des gens que je suis. */
async function followedIds(viewerId: string, usernames: string[]) {
  if (!usernames.length) return [];
  const rows = await prisma.follow.findMany({
    where: { followerId: viewerId, followee: { username: { in: usernames.map((u) => u.replace(/^@/, "").toLowerCase()) } } },
    select: { followeeId: true },
  });
  return rows.map((r) => r.followeeId);
}

export async function createGroup(viewerIn: Viewer | null, raw: unknown) {
  const viewer = requireActive(viewerIn);
  const input = groupSchema.parse(raw ?? {});
  if ((await prisma.followGroup.count({ where: { ownerId: viewer.id } })) >= MAX_GROUPS) {
    throw new AppError("VALIDATION", `${MAX_GROUPS} groupes maximum.`);
  }
  const ids = await followedIds(viewer.id, input.usernames);
  const g = await prisma.followGroup.create({
    data: { ownerId: viewer.id, name: input.name, members: { create: ids.map((userId) => ({ userId })) } },
  });
  return { id: g.id };
}

async function ownGroup(viewerId: string, id: string) {
  const g = await prisma.followGroup.findUnique({ where: { id }, select: { ownerId: true } });
  if (!g || g.ownerId !== viewerId) throw new AppError("NOT_FOUND", "Groupe introuvable.");
}

export async function updateGroup(viewerIn: Viewer | null, id: string, raw: unknown) {
  const viewer = requireActive(viewerIn);
  await ownGroup(viewer.id, id);
  const input = groupSchema.parse(raw ?? {});
  const ids = await followedIds(viewer.id, input.usernames);
  await prisma.$transaction([
    prisma.followGroup.update({ where: { id }, data: { name: input.name } }),
    prisma.followGroupMember.deleteMany({ where: { groupId: id } }),
    prisma.followGroupMember.createMany({ data: ids.map((userId) => ({ groupId: id, userId })) }),
  ]);
  return { id };
}

export async function deleteGroup(viewerIn: Viewer | null, id: string) {
  const viewer = requireActive(viewerIn);
  await ownGroup(viewer.id, id);
  await prisma.followGroup.delete({ where: { id } });
  return { ok: true };
}

/** Choix « Qui le voit en premier ? » à la création : vérifie le groupe et calcule la fin de la priorité. */
export async function circleData(viewerId: string, circle: "ALL" | "FIRST" | "ONLY", groupId: string | null | undefined, now = new Date()) {
  if (circle === "ALL") return { circle, circleUntil: null, circleGroupId: null };
  if (groupId) await ownGroup(viewerId, groupId);
  else if (!(await prisma.follow.count({ where: { followerId: viewerId } }))) {
    throw new AppError("VALIDATION", "Suis d'abord des gens rencontrés sur un Moment.", { circle: "Tu ne suis encore personne." });
  }
  return { circle, circleUntil: circle === "FIRST" ? new Date(now.getTime() + FIRST_HOURS * 3600_000) : null, circleGroupId: groupId ?? null };
}
