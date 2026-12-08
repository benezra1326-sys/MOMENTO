import { prisma } from "@/lib/db";
import { requireActive, type Viewer } from "@/lib/auth";
import { homeCity } from "@/config/product";
import { blockedUserIds } from "./safety";
import { personSelect, toPerson } from "./mappers";
import { getFeed } from "./moments";
import { currentTier } from "./billing";
import type { MomentCardDTO, PersonSummary } from "./types";

/**
 * Qui a vu tes Moments (Upclose+ et Black) et Moments suggérés (Black).
 * Les visites de profil ne sont plus ni comptées ni montrées (2026-12-04 : trop intrusif, côté appli de rencontre).
 * Les visites sont comptées une fois par personne, cible et jour ; jamais celles de l'hôte sur son propre Moment.
 */
export async function recordView(viewer: Viewer | null, ownerId: string, target: string) {
  if (!viewer || viewer.id === ownerId || target === "profile") return;
  const day = new Date().toISOString().slice(0, 10);
  try {
    await prisma.profileView.createMany({ data: [{ viewerId: viewer.id, ownerId, target, day }], skipDuplicates: true });
  } catch {
    // Une visite non comptée ne doit jamais empêcher d'afficher la page.
  }
}

export type ViewRow = { person: PersonSummary; lastAt: string; profile: boolean; moments: { id: string; title: string }[] };

export async function myViews(viewerIn: Viewer | null): Promise<{ unlocked: boolean; people: number; rows: ViewRow[] }> {
  const viewer = requireActive(viewerIn);
  const since = new Date(Date.now() - 30 * 86400_000);
  const blocked = await blockedUserIds(viewer.id);
  const views = await prisma.profileView.findMany({
    where: { ownerId: viewer.id, target: { not: "profile" }, createdAt: { gt: since }, viewer: { status: "ACTIVE" }, ...(blocked.length ? { viewerId: { notIn: blocked } } : {}) },
    include: { viewer: { select: personSelect } },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  // Qui a vu tes Moments : inclus dans Upclose+ et Black depuis la grille du 2026-12-08.
  const unlocked = (await currentTier(viewer)) !== "free";
  const byPerson = new Map<string, ViewRow>();
  for (const v of views) {
    const row = byPerson.get(v.viewerId) ?? { person: toPerson(v.viewer), lastAt: v.createdAt.toISOString(), profile: false, moments: [] };
    if (v.target === "profile") row.profile = true;
    else if (!row.moments.some((m) => m.id === v.target)) row.moments.push({ id: v.target, title: "" });
    byPerson.set(v.viewerId, row);
  }
  if (!unlocked) return { unlocked, people: byPerson.size, rows: [] };
  const ids = [...new Set([...byPerson.values()].flatMap((r) => r.moments.map((m) => m.id)))];
  const titles = new Map((await prisma.moment.findMany({ where: { id: { in: ids } }, select: { id: true, title: true } })).map((m) => [m.id, m.title]));
  const rows = [...byPerson.values()].map((r) => ({ ...r, moments: r.moments.filter((m) => titles.has(m.id)).map((m) => ({ id: m.id, title: titles.get(m.id)! })) }));
  return { unlocked, people: rows.length, rows };
}

/**
 * Moments pour toi (Upclose Black) : les Moments à venir qui te correspondent le mieux, avec la raison de chaque suggestion.
 * On ne propose plus de profils (2026-12-04 : l'appli met en avant les Moments, pas les personnes).
 * Mêmes règles que le feed « Pour toi » : ta ville, tes goûts, jamais de Moment bloqué ni réservé aux adultes pour un mineur.
 * On écarte les Moments que tu organises ou que tu as déjà rejoints / demandés.
 */
export async function suggestMoments(viewerIn: Viewer | null): Promise<{ unlocked: boolean; city: string; items: MomentCardDTO[] }> {
  const viewer = requireActive(viewerIn);
  const city = homeCity(viewer.city);
  if ((await currentTier(viewer)) !== "black") return { unlocked: false, city, items: [] };
  const page = await getFeed(viewer, { sort: "best", city, limit: 30 });
  const items = page.items.filter((m) => !m.isHost && !m.viewerMembership && m.spotsLeft > 0).slice(0, 12);
  return { unlocked: true, city, items };
}
