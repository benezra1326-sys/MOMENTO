import { tierOf } from "@/lib/premium";
import { PremiumNudge } from "@/components/PremiumNudge";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowRight, MapPin, ShieldCheck, Star } from "lucide-react";
import { getViewerSafe } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { productConfig } from "@/config/product";
import { loadFeed } from "@/server/loaders";
import { FeedFilters } from "@/components/FeedFilters";
import { MomentCard } from "@/components/MomentCard";
import { FeedList } from "@/components/FeedList";
import { OfflineDemoNotice } from "@/components/States";
import { getT } from "@/lib/i18n/server";
import { canSeeAdult, followedMoments } from "@/server/moments";
import { momentsToRate } from "@/server/ratings";
import { RatePrompt } from "@/components/RateFlow";
import { Picto } from "@/components/Picto";

export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;

function flat(sp: Awaited<SP>) {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && v) out[k] = v;
  return out;
}

export default async function FeedPage({ searchParams }: { searchParams: SP }) {
  const viewer = await getViewerSafe();
  const t = await getT();
  const query = flat(await searchParams);
  delete query.cursor;
  // Sans compte : seulement la présentation et la demande d'invitation, aucun Moment ni filtre (connexion obligatoire).
  if (!viewer) {
    return (
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-[2rem] border border-border bg-surface px-6 py-8 text-white sm:px-10 sm:py-12">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-lilac/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-28 left-10 h-72 w-72 rounded-full bg-accent/40 blur-3xl" />
          <p className="eyebrow relative !text-white/60">{t("Marbella · Málaga")}</p>
          <h1 className="font-display relative mt-3 max-w-2xl text-[clamp(2rem,6vw,3.4rem)] leading-[1.05]">
            {t(productConfig.bigIdea)}
          </h1>
          <p className="relative mt-3 max-w-xl text-[15px] text-white/75 sm:mt-4 sm:text-base">
            {t("Un café, un dîner, un run, une soirée, un voyage : tout commence par une envie. Crée un Moment ou rejoins celui de quelqu'un, l'hôte accepte, et vous le vivez pour de vrai.")}
          </p>
          <p className="font-display relative mt-3 text-lg italic text-white/90">{t(productConfig.tagline)}</p>
          <div className="relative mt-6 flex flex-wrap gap-2.5 sm:mt-7 sm:gap-3">
            <Link href="/inscription" className="bg-cream text-night hover:bg-white inline-flex min-h-11 items-center gap-2 rounded-2xl px-5 font-semibold">
              {t("Demander une invitation")} <ArrowRight size={18} />
            </Link>
            <Link href="/connexion" className="inline-flex min-h-11 items-center rounded-2xl border border-white/25 px-5 font-semibold text-white hover:bg-white/10">
              {t("J'ai déjà un compte")}
            </Link>
          </div>
          <ul className="relative mt-7 grid gap-3 text-sm text-white/80 sm:grid-cols-3">
            <li className="flex items-start gap-2.5"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-white" aria-hidden /> {t("Profils vérifiés par une courte vidéo selfie.")}</li>
            <li className="flex items-start gap-2.5"><MapPin size={18} className="mt-0.5 shrink-0 text-white" aria-hidden /> {t("L'adresse exacte n'est donnée qu'aux personnes acceptées.")}</li>
            <li className="flex items-start gap-2.5"><Star size={18} className="mt-0.5 shrink-0 text-white" aria-hidden /> {t("Après chaque Moment, chacun dit ce qu'il a aimé.")}</li>
          </ul>
          <p className="relative mt-6 text-xs text-white/50">
            <Link href="/cgu" className="underline-offset-2 hover:underline">{t("Conditions d'utilisation")}</Link> ·{" "}
            <Link href="/confidentialite" className="underline-offset-2 hover:underline">{t("Confidentialité")}</Link>
          </p>
        </section>
      </div>
    );
  }
  // Le feed part de la ville du profil ; « Toutes les villes » reste un choix explicite (city=toutes).
  if (viewer && !query.city && !query.near) {
    const key = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const home = productConfig.cities.find((c) => key(c) === key(viewer.city ?? ""));
    if (home) redirect(`/?${new URLSearchParams({ ...query, city: home })}`);
  }
  // Requête séquentielle (une seule connexion en production) : un Moment vécu à noter, en tête du fil.
  const toRate = viewer ? await momentsToRate(viewer).catch(() => []) : [];
  const people = await followedMoments(viewer).catch(() => []);

  const feed = await loadFeed(viewer, query);
  const prefs = viewer ? await prisma.user.findUnique({ where: { id: viewer.id }, select: { autoplayVideos: true, likedCategories: true } }).catch(() => null) : null;
  const autoplay = prefs?.autoplayVideos ?? true;
  const liked = prefs?.likedCategories ?? [];
  const tastesOn = !!viewer && liked.length > 0 && !query.category;


  const moments = (
    <FeedList key={JSON.stringify(query)} initial={feed} query={new URLSearchParams(query).toString()} autoplay={autoplay} signedIn={!!viewer} />
  );

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">{t("Bonjour {name}", { name: viewer.name.split(" ")[0] })}</p>
        <h1 className="font-display mt-1 text-[clamp(1.9rem,5vw,2.8rem)] leading-tight">
          {query.when === "weekend" ? t("Qu'est-ce qu'on vit ce week-end ?") : query.when === "tonight" ? t("Qu'est-ce qu'on vit ce soir ?") : query.when === "now" ? t("Qu'est-ce qu'on vit maintenant ?") : t("Qu'est-ce qu'on vit bientôt ?")}
        </h1>
      </header>

      {feed.source === "demo-fallback" && <OfflineDemoNotice />}
      {toRate[0] && <RatePrompt item={toRate[0]} />}
      {people.length > 0 && (
        <section aria-labelledby="tes-gens" className="-mx-4 sm:mx-0">
          <h2 id="tes-gens" className="px-4 font-display text-xl sm:px-0">
            {t("Tes gens")} <span className="text-base font-normal text-muted">· {people.length} {people.length > 1 ? t("Moments") : t("Moment")}</span>
          </h2>
          <ul className="mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:px-0">
            {people.map((m) => (
              <li key={m.id} className="w-[15.5rem] shrink-0 snap-start">
                <MomentCard moment={m} signedIn />
              </li>
            ))}
          </ul>
        </section>
      )}

      <Suspense>
        <FeedFilters showAdult={canSeeAdult(viewer)} />
      </Suspense>
      {viewer && !liked.length && (
        <Link href="/bienvenue?suite=%2F" className="card flex items-center gap-3 p-4 hover:border-ink/30">
          <Picto name="date" size={30} />
          <span className="flex-1">
            <span className="block font-semibold">{t("Qu'est-ce qui te plaît ?")}</span>
            <span className="block text-sm text-muted">{t("Choisis tes types de Moments : ton feed ne montrera que ça.")}</span>
          </span>
          <ArrowRight size={18} className="text-muted" />
        </Link>
      )}
      {tastesOn && (
        <p className="-mt-2 text-sm text-muted">
          {query.all ? t("Tous les Moments") : t("Selon tes goûts")} ·{" "}
          <Link href="/moi#gouts" className="font-semibold text-accent">{t("Modifier")}</Link> ·{" "}
          <Link href={`/?${new URLSearchParams(query.all ? Object.fromEntries(Object.entries(query).filter(([k]) => k !== "all")) : { ...query, all: "1" }).toString()}`} className="font-semibold text-accent">
            {query.all ? t("Selon mes goûts") : t("Tout voir")}
          </Link>
        </p>
      )}
      {viewer && tierOf(viewer) !== "black" && feed.source === "database" && <PremiumNudge tier={tierOf(viewer) as "free" | "plus"} />}
      {moments}
    </div>
  );
}
