import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarHeart, ChevronRight, Eye, Users } from "lucide-react";
import { getViewerSafe } from "@/lib/auth";
import { myInvitations } from "@/server/memberships";
import { myHostedMoments } from "@/server/moments";
import { formatMomentDate, formatMomentTime } from "@/lib/time";
import { getLocale } from "@/lib/i18n/server";
import { momentsToRate } from "@/server/ratings";
import { RatePrompt } from "@/components/RateFlow";
import { InvitationsView, type InvitationsData } from "@/components/InvitationsView";
import { PageTitle } from "@/components/States";
import { getT, pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("Activité");
export const dynamic = "force-dynamic";

/** Activité : l'agenda (à venir, demandes, invitations), les Moments à noter et les notifications. */
export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ onglet?: string }> }) {
  const viewer = await getViewerSafe();
  if (!viewer) redirect("/connexion?suite=/activite");
  const { onglet } = await searchParams;
  const t = await getT();
  // Requêtes séquentielles : une seule connexion à la base en production.
  const data = (await myInvitations(viewer)) as InvitationsData;
  const toRate = await momentsToRate(viewer).catch(() => []);
  const hosted = await myHostedMoments(viewer).catch(() => []);
  const locale = await getLocale();
  return (
    <>
      <PageTitle eyebrow={t("Ton agenda")} title={t("Activité")} />
      {toRate.length > 0 && <div className="mb-6 space-y-3">
        {toRate.map((m) => <RatePrompt key={m.id} item={m} compact />)}
      </div>}
      <div className="mb-6 grid gap-2 sm:grid-cols-2">
        <Link href="/vues" className="card flex items-center gap-3 px-4 py-3 text-sm">
          <span className="icon-tile h-9 w-9 bg-lilac"><Eye size={17} aria-hidden /></span> <span className="flex-1">{t("Qui a vu tes Moments et ton profil")}</span> <ChevronRight size={16} className="text-muted" />
        </Link>
        <Link href="/personnes" className="card flex items-center gap-3 px-4 py-3 text-sm">
          <span className="icon-tile h-9 w-9 bg-paper"><Users size={17} aria-hidden /></span> <span className="flex-1">{t("Personnes pour toi")}</span> <ChevronRight size={16} className="text-muted" />
        </Link>
      </div>
      {hosted.length > 0 && (
        <section className="mb-6 space-y-2" aria-labelledby="mes-moments-organises">
          <h2 id="mes-moments-organises" className="font-display text-xl">{t("Les Moments que tu organises")}</h2>
          <ul className="space-y-2">
            {hosted.map((m) => {
              const d = formatMomentDate(m.startsAt, m.timezone, locale);
              return (
                <li key={m.id}>
                  <Link href={m.status === "DRAFT" ? `/moments/${m.id}/modifier` : `/moments/${m.id}`} className="card flex items-center gap-3 px-4 py-3">
                    <span className="icon-tile h-9 w-9" aria-hidden><CalendarHeart size={17} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{t(m.title)}</span>
                      <span className="block text-sm text-muted">
                        {d.charAt(0).toUpperCase() + d.slice(1)} · {formatMomentTime(m.startsAt, m.timezone, locale)} ·{" "}
                        {m.status === "DRAFT" ? t("Brouillon") : t("{a} sur {c} places prises", { a: m.accepted, c: m.capacity })}
                      </span>
                    </span>
                    {m.pending > 0 && <span className="pill shrink-0 bg-primary text-white">{m.pending === 1 ? t("1 demande") : t("{n} demandes", { n: m.pending })}</span>}
                    <ChevronRight size={16} className="shrink-0 text-muted" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <InvitationsView data={data} initialTab={onglet} />
    </>
  );
}
