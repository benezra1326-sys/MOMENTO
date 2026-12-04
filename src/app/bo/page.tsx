import Link from "next/link";
import { requireBo } from "@/server/bo/auth";
import { alerts, dashboard } from "@/server/bo/stats";
import { Bars, Card, euros, Kpi, Legend, LineChart, shortDay } from "@/components/bo/Charts";
import { PageHead, parseRange, RangeTabs } from "@/components/bo/Page";

export const metadata = { title: "Tableau de bord" };
export const dynamic = "force-dynamic";

const n = (v: number) => v.toLocaleString("fr-FR");

export default async function BoHome({ searchParams }: { searchParams: Promise<{ periode?: string }> }) {
  const viewer = await requireBo("stats");
  const range = parseRange((await searchParams).periode);
  const d = await dashboard(range);
  const k = d.kpis;
  const al = alerts(d);
  const first = d.funnel[0].value || 1;
  const hello = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  return (
    <>
      <PageHead title={`${hello >= 5 && hello < 18 ? "Bonjour" : "Bonsoir"} ${viewer.name.split(" ")[0]}`} sub={`${n(k.newAccounts)} comptes créés et ${n(k.momentsCreated)} Moments créés sur ${range === 365 ? "un an" : `${range} jours`}. Données démo exclues.`}>
        <RangeTabs base="/bo" current={range} />
      </PageHead>
      {al.length > 0 && (
        <div className="mb-4 grid gap-2">
          {al.map((a) => (
            <div key={a.text} className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-sm ${a.level === "red" ? "bg-danger-soft text-danger" : a.level === "amber" ? "bg-warn-soft text-warn" : "bg-success-soft text-success"}`}>
              <span>{a.text}</span>
              <Link href={a.href} className="whitespace-nowrap font-semibold underline-offset-2 hover:underline">{a.cta} →</Link>
            </div>
          ))}
        </div>
      )}
      <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Membres" value={n(k.members)} hint={`${n(k.accounts)} comptes`} />
        <Kpi label="Nouveaux comptes" value={n(k.newAccounts)} delta={k.newAccountsDelta} hint="vs période d'avant" />
        <Kpi label="Actifs sur 7 jours" value={n(k.active7)} hint={k.members ? `${Math.round((k.active7 / Math.max(1, k.accounts)) * 100)} % des comptes` : ""} />
        <Kpi label="Moments créés" value={n(k.momentsCreated)} delta={k.momentsCreatedDelta} />
        <Kpi label="Moments vécus" value={n(k.momentsLived)} delta={k.momentsLivedDelta} hint={`${n(k.momentsUpcoming)} à venir`} />
        <Kpi label="Revenu mensuel" value={euros(k.mrrCents)} hint={`${n(k.paying)} payants, ${n(k.premium)} premium`} />
      </div>
      <div className="mb-4 grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card title="Activité par jour" sub="Comptes créés, demandes pour rejoindre et Moments créés">
          <Legend items={[{ color: "var(--color-primary)", label: "Comptes créés" }, { color: "var(--color-accent)", label: "Demandes pour rejoindre" }, { color: "var(--color-success)", label: "Moments créés" }]} />
          <LineChart labels={d.series.signups.map((p) => shortDay(p.day))} lines={[
            { values: d.series.signups.map((p) => p.value), color: "var(--color-primary)", label: "Comptes créés", area: true },
            { values: d.series.joins.map((p) => p.value), color: "var(--color-accent)", label: "Demandes" },
            { values: d.series.moments.map((p) => p.value), color: "var(--color-success)", label: "Moments créés" },
          ]} />
        </Card>
        <Card title="Du compte au Moment vécu" sub={`Comptes créés sur la période et ce qu'ils sont devenus`}>
          <Bars rows={d.funnel.map((f, i) => ({ label: f.label, value: f.value, note: i ? `${n(f.value)} · ${Math.round((f.value / first) * 100)} %` : n(f.value) }))} />
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="À traiter">
          <ul className="divide-y divide-border text-sm">
            {[
              [k.waitlist, "demandes d'entrée", "/bo/acces"],
              [k.openReports, "signalements ouverts", "/bo/moderation"],
              [k.pendingSelfies, "selfies à vérifier", "/bo/moderation?onglet=selfies"],
            ].map(([v, label, href]) => (
              <li key={String(label)} className="flex items-center justify-between gap-3 py-3">
                <span><b className="font-display text-xl">{v as number}</b> {label as string}</span>
                <Link href={href as string} className="btn-secondary min-h-9 px-3 text-sm">Ouvrir</Link>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Types de Moments" sub="Part des Moments créés (hors démo)">
          <Bars rows={d.categories} color="var(--color-accent)" suffix={(v, t) => `${Math.round((v / t) * 100)} %`} />
        </Card>
        <Card title="Villes" sub="Membres par ville">
          <Bars rows={d.cities} />
        </Card>
      </div>
    </>
  );
}
