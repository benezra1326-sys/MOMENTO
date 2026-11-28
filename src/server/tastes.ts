import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireActive, type Viewer } from "@/lib/auth";
import { ADULT_CATEGORY, categories } from "@/config/product";

const ids = categories.map((c) => c.id) as [string, ...string[]];
const tastesSchema = z.object({
  categories: z.array(z.enum(ids)).min(1, "Choisis au moins un type de Moment.").max(categories.length),
});

/** Les types de Moments qui plaisent à la personne (vide = tout). */
export async function likedCategoriesOf(viewer: Viewer | null): Promise<string[]> {
  if (!viewer) return [];
  const u = await prisma.user.findUnique({ where: { id: viewer.id }, select: { likedCategories: true } });
  return u?.likedCategories ?? [];
}

export async function setMyTastes(viewerIn: Viewer | null, raw: unknown) {
  const viewer = requireActive(viewerIn);
  const input = tastesSchema.parse(raw ?? {});
  const list = [...new Set(input.categories)].filter((c) => c !== ADULT_CATEGORY || viewer.showAdult);
  await prisma.user.update({ where: { id: viewer.id }, data: { likedCategories: list } });
  return { categories: list };
}

/**
 * Filtre « selon tes goûts » : les catégories choisies, plus l'espace 18+ si la personne l'a activé
 * (il a son propre réglage). Renvoie null quand rien n'est choisi : on montre tout.
 */
export function tasteFilter(liked: string[], showAdult: boolean): string[] | null {
  if (!liked.length) return null;
  const set = new Set(liked);
  if (showAdult) set.add(ADULT_CATEGORY);
  return [...set];
}
