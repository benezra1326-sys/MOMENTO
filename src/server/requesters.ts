import { prisma } from "@/lib/db";
import { reputations } from "./ratings";

/**
 * Ce que l'hôte voit d'une personne qui demande à venir : âge (si connu), note et nombre d'avis.
 * Le badge « profil vérifié » est déjà dans PersonSummary. Rien d'autre n'est exposé.
 */
export type RequesterInfo = { age: number | null; ratingAvg: number | null; ratingCount: number };

function ageOn(birth: Date, now = new Date()) {
  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  const m = now.getUTCMonth() - birth.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < birth.getUTCDate())) age--;
  return age;
}

export async function requesterInfo(userIds: string[]): Promise<Map<string, RequesterInfo>> {
  const ids = [...new Set(userIds)];
  const out = new Map<string, RequesterInfo>();
  if (!ids.length) return out;
  // Requêtes séquentielles : une seule connexion à la base en production.
  const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, birthDate: true } });
  const reps = await reputations(ids);
  for (const u of users) {
    const rep = reps.get(u.id);
    out.set(u.id, {
      age: u.birthDate ? ageOn(u.birthDate) : null,
      ratingAvg: rep?.avg ?? null,
      ratingCount: rep?.count ?? 0,
    });
  }
  return out;
}

/** Ajoute `info` aux lignes d'une liste de demandes. */
export async function withRequesterInfo<T extends { user: { id: string } }>(rows: T[]): Promise<(T & { info: RequesterInfo | null })[]> {
  const infos = await requesterInfo(rows.map((r) => r.user.id));
  return rows.map((r) => ({ ...r, info: infos.get(r.user.id) ?? null }));
}
