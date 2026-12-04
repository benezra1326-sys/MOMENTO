import gallery from "./demo-gallery.json";

/**
 * Visuels proposés à la création d'un Moment et pour les tuiles Explorer : photos sous licence libre
 * (voir public/demo/CREDITS.md) stockées dans Vercel Blob, sinon illustration locale du même nom.
 */
export function galleryUrl(name: string): string {
  return (gallery as Record<string, string>)[name] ?? `/demo/moments/${name}.webp`;
}

/** Toutes les URL de la galerie (à ne jamais supprimer du stockage : elles sont partagées). */
export const galleryUrls: ReadonlySet<string> = new Set(Object.values(gallery as Record<string, string>));

/** Photo par défaut de chaque envie : un Moment n'est jamais sans image (refonte 2026-12). */
export const categoryCovers: Record<string, string[]> = {
  dinner: ["dinner-1", "dinner-2"], drinks: ["drinks-1", "drinks-2"], sunset: ["sunset-2", "sunset-1"], coffee: ["coffee-1", "coffee-2"],
  brunch: ["brunch-1", "brunch-2"], gallery: ["gallery-1", "gallery-2"], walk: ["walk-1", "walk-2"], sport: ["sport-1", "sport-2"],
  party: ["party-1", "party-2"], boat: ["boat-1", "boat-2"], other: ["other-1", "other-2"], culture: ["gallery-2"], travel: ["walk-2"],
  networking: ["drinks-2"], date: ["dinner-2", "drinks-1"], adult: ["party-2"],
};

/** URL de la photo par défaut d'une envie ; `seed` (l'id ou le titre) varie la photo entre deux Moments de la même envie. */
export function coverFor(category: string, seed = ""): string {
  const list = categoryCovers[category] ?? categoryCovers.other;
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return galleryUrl(list[h % list.length]);
}
