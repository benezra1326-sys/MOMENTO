import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewerSafe } from "@/lib/auth";
import { getMyProfile, getPublicProfile } from "@/server/accounts";
import { listMyBlocks } from "@/server/safety";
import { ProfileHeader, ProfileMoments } from "@/components/ProfileHeader";
import { ProfileSettings } from "@/components/ProfileSettings";
import { LightToggle } from "@/components/LightToggle";
import { cookies } from "next/headers";
import { isKnownMinor } from "@/lib/age";
import { getT, pageTitle } from "@/lib/i18n/server";
import { Crown, HeartHandshake, Gem, Users } from "lucide-react";
import { tierOf } from "@/lib/premium";
import { blackThemeOn } from "@/lib/theme";
import { ThemeToggle } from "@/components/ThemeToggle";
import { MyInvitations } from "@/components/Invitations";
import { myInvitations } from "@/server/invitations";

export const generateMetadata = pageTitle("Mon profil");
export const dynamic = "force-dynamic";

export default async function MePage({ searchParams }: { searchParams: Promise<{ bienvenue?: string }> }) {
  const viewer = await getViewerSafe();
  if (!viewer) redirect("/connexion?suite=/moi");
  const { bienvenue } = await searchParams;
  const t = await getT();
  // Requêtes séquentielles : une seule connexion à la base en production.
  const me = await getMyProfile(viewer);
  const profile = await getPublicProfile(viewer, viewer.username);
  const blocks = await listMyBlocks(viewer);
  const tier = tierOf(viewer);
  const black = await blackThemeOn(viewer);
  const invites = viewer.isDemo ? null : await myInvitations(viewer).catch(() => null);
  return (
    <div className="space-y-8">
      <ProfileHeader p={profile} pending={!!viewer.verificationPending}>
        <a href="#modifier" className="btn-primary">{t("Modifier")}</a>
        <Link href={`/u/${viewer.username}`} className="btn-secondary">{t("Aperçu public")}</Link>
        <Link href="/premium" className="btn-secondary">{profile.tier !== "free" ? t("Mon abonnement") : t("Offres")}</Link>
      </ProfileHeader>
      <section className={`flex flex-wrap items-center gap-4 rounded-3xl border p-5 ${tier === "black" ? "border-[#d4af6a]/50 bg-black text-cream" : "border-[#d4af6a]/30 bg-[radial-gradient(120%_100%_at_100%_0%,#3a2f17_0%,transparent_60%)]"}`}>
        <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-black text-[#e2c486] ring-1 ring-[#d4af6a]/50">
          {tier === "free" ? <Gem size={22} aria-hidden /> : <Crown size={22} aria-hidden />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{tier === "black" ? t("Tu es membre Upclose Black") : tier === "plus" ? t("Tu es membre Upclose+") : t("Offre gratuite")}</p>
          <p className="text-sm text-muted">
            {tier === "black" ? t("Qui a vu tes Moments, Moments pour toi, Moments réservés, 4 boosts par mois.") : tier === "plus" ? t("Passe à Black pour voir qui a vu tes Moments, recevoir des suggestions et le thème noir et or.") : t("Compare Upclose+ et Black : Moments illimités, boosts, qui a vu tes Moments…")}
          </p>
        </div>
        <Link href="/premium" className="btn-secondary w-full sm:w-auto">{tier === "free" ? t("Voir les offres") : t("Gérer mon offre")}</Link>
        {tier === "black" && (
          <div className="flex w-full flex-wrap gap-2">
            <Link href="/vues" className="btn-secondary flex-1">{t("Qui a vu mes Moments")}</Link>
            <Link href="/pour-toi" className="btn-secondary flex-1">{t("Moments pour toi")}</Link>
          </div>
        )}
        {tier === "black" && <div className="w-full"><ThemeToggle black={black} /></div>}
      </section>
      {invites && <MyInvitations initial={invites} admin={viewer.role === "ADMIN"} />}
      <Link href="/proches" className="card flex items-center gap-4 p-5 hover:border-ink/30">
        <span className="icon-tile h-12 w-12 bg-lilac"><HeartHandshake size={22} aria-hidden /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{t("Mes proches")}</span>
          <span className="block text-sm text-muted">{t("Qui sait où tu es pendant un Moment, et ce que vivent tes proches.")}</span>
        </span>
      </Link>
      <Link href="/moi/gens" className="card flex items-center gap-4 p-5 hover:border-ink/30">
        <span className="icon-tile h-12 w-12 bg-lilac"><Users size={22} aria-hidden /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{t("Mes gens")}</span>
          <span className="block text-sm text-muted">{t("Les personnes que tu suis après un Moment, et tes petits groupes.")}</span>
        </span>
      </Link>
      {!black && <LightToggle light={(await cookies()).get("upclose_theme")?.value === "clair"} />}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="order-2 lg:order-1"><ProfileMoments p={profile} narrow /></div>
        <div id="modifier" className="order-1 scroll-mt-20 lg:order-2"><ProfileSettings minor={isKnownMinor(viewer.birthDate)} me={me} blocks={blocks} welcome={bienvenue === "1"} /></div>
      </div>
    </div>
  );
}
