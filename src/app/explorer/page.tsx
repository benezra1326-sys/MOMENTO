import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import { galleryUrl } from "@/lib/gallery";
import { prisma } from "@/lib/db";
import { homeCity, productConfig, visibleCategories } from "@/config/product";
import { getViewerSafe } from "@/lib/auth";
import { canSeeAdult } from "@/server/moments";
import { blockedUserIds } from "@/server/safety";
import { PageTitle } from "@/components/States";
import { getT, pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("Explorer");
export const dynamic = "force-dynamic";

const covers: Record<string, string> = {
  dinner: "dinner-1", drinks: "drinks-1", sunset: "sunset-2", coffee: "coffee-1", brunch: "brunch-1",
  gallery: "gallery-1", walk: "walk-1", sport: "sport-1", party: "party-1", boat: "boat-1", other: "other-1",
  culture: "gallery-2", travel: "walk-2", networking: "drinks-2", date: "dinner-2", adult: "party-2",
};

export default async function ExplorePage({ searchParams }: { searchParams: Promise<{ city?: string }> }) {
  const { city: rawCity } = await searchParams;
  const t = await getT();
  const viewer = await getViewerSafe();
  // On part de ta ville (ou Marbella) ; « Partout » reste un choix explicite (city=toutes).
  if (!rawCity) redirect(`/explorer?city=${encodeURIComponent(homeCity(viewer?.city))}`);
  const city = rawCity === "toutes" ? undefined : rawCity;
  const adult = canSeeAdult(viewer);
  const blocked = viewer ? await blockedUserIds(viewer.id).catch(() => []) : [];
  const counts = await prisma.moment
    .groupBy({
      by: ["category"],
      where: {
        status: "PUBLISHED",
        visibility: { in: ["PUBLIC", "REQUEST"] },
        startsAt: { gte: new Date() },
        ...(adult ? {} : { isAdult: false }),
        ...(blocked.length ? { hostId: { notIn: blocked } } : {}),
        ...(city ? { city: { equals: city, mode: "insensitive" } } : {}),
      },
      _count: { _all: true },
    })
    .catch(() => []);
  const byCat = new Map(counts.map((c) => [c.category, c._count._all]));
  const q = (cat: string) => `/?${new URLSearchParams({ category: cat, ...(city ? { city } : {}) })}`;

  return (
    <>
      <PageTitle eyebrow={t("Explorer")} title={t("Trouve ton prochain Moment")} />
      <div className="scroll-row -mx-4 mb-6 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" aria-label={t("Ville")}>
        <Link href="/explorer?city=toutes" className={`chip ${!city ? "chip-active" : ""}`}>{t("Partout")}</Link>
        {productConfig.cities.map((c) => (
          <Link key={c} href={`/explorer?city=${encodeURIComponent(c)}`} className={`chip ${city === c ? "chip-active" : ""}`}>{c}</Link>
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {/* Seulement les envies où il se passe quelque chose : une catégorie vide n'apprend rien. */}
        {visibleCategories(adult).filter((c) => (byCat.get(c.id) ?? 0) > 0).map((c) => {
          const n = byCat.get(c.id) ?? 0;
          return (
            <li key={c.id}>
              <Link href={q(c.id)} className="group relative block aspect-[4/5] overflow-hidden rounded-3xl bg-night">
                <Image src={galleryUrl(covers[c.id] ?? "other-1")} alt="" fill sizes="(min-width: 1024px) 22vw, 45vw" className="object-cover transition-transform duration-700 group-hover:scale-105" />
                <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
                <span className="absolute inset-x-0 bottom-0 p-4 text-white">
                  <span className="font-display block text-2xl leading-tight">{t(c.label)}</span>
                  <span className="text-sm text-white/80">{t("{n} à venir", { n })}</span>
                </span>
              </Link>
            </li>
          );
        })}
        <li>
          <Link href={viewer ? "/moments/nouveau" : "/connexion?suite=/moments/nouveau"} className="flex aspect-[4/5] -rotate-1 flex-col justify-between rounded-3xl bg-paper p-4 text-night transition-transform hover:rotate-0">
            <span className="icon-tile h-12 w-12"><Plus size={24} strokeWidth={3} aria-hidden /></span>
            <span>
              <span className="font-display block text-2xl leading-tight">{counts.length ? t("Rien pour ton envie ?") : t("Rien de prévu ici pour l'instant")}</span>
              <span className="mt-1 block text-sm font-semibold text-paper-muted">{t("Propose ton Moment : d'autres n'attendent que ça.")}</span>
            </span>
          </Link>
        </li>
      </ul>
    </>
  );
}
