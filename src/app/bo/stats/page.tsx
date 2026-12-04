import { requireBo } from "@/server/bo/auth";
import { dashboard } from "@/server/bo/stats";
import { Bars, Card, Kpi, Legend, LineChart, shortDay } from "@/components/bo/Charts";
import { PageHead, parseRange, RangeTabs } from "@/components/bo/Page";

export const metadata = { title: "Statistiques et prévisions" };
export const dynamic = "force-dynamic";

const n = (v: number) => v.toLocaleString("fr-FR");
const p = (v: number | null) => (v == null ? "—" : `${v} %`);

export default async function BoStats({ searchParams }: { searchParams: Promise<{ periode?: string }> }) {
  await requireBo("stats");
  const range = parseRange((await searchParams).periode);
  const d = await dashboard(range);
  const k = d.kpis;
  // Historique complet (cumul), réduit à ~60 points pour rester lisible.
  const stepH = Math.max(1, Math.ceil(d.history.length / 60));
  const hist = d.history.filter((_, i) => i % stepH === 0 || i === d.history.length - 1);
  const fc = d.forecast.filter((_, i) => (i + 1) % stepH === 0).map((f) => ({ ...f, label: shortDay(f.day) }));
  const last = d.forecast[d.forecast.length - 1];
  return (
    <>
      <PageHead title="Statistiques et prévisions" sub="Toute l'évolution depuis le premier compte. Données démo exclues.">
        <RangeTabs base="/bo/stats" current={range} />
      </PageHead>
      <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Retour après 7 jours" value={p(k.retention7)} hint="inscrits revenus" />
        <Kpi label="Retour après 30 jours" value={p(k.retention30)} />
        <Kpi label="Note moyenne" value={k.avgRating == null ? "—" : `${k.avgRating.toFixed(1).replace(".", ",")} / 5`} />
        <Kpi label="Absences signalées" value={p(k.noShowRate)} hint="des notes" />
        <Kpi label="Délai de réponse des hôtes" value={k.medianDelayMin == null ? "—" : k.medianDelayMin < 90 ? `${k.medianDelayMin} min` : `${Math.round(k.medianDelayMin / 60)} h`} hint="médian" />
        <Kpi label="Invitations utilisées" value={p(k.invitationsUsed)} hint={`${n(k.invitationsSent)} envoyées`} />
      </div>
      <div className="mb-4 grid gap-4 xl:grid-cols-2">
        <Card title={last ? `Prévision : environ ${n(last.value)} comptes dans 60 jours` : "Prévision"} sub={`Au rythme actuel (${String(d.signupsPerDayNow).replace(".", ",")} comptes par jour). Zone : fourchette probable.`}>
          <Legend items={[{ color: "var(--color-primary)", label: "Comptes (cumul réel)" }, { color: "var(--color-accent)", label: "Prévision", dashed: true }]} />
          <LineChart labels={hist.map((x) => shortDay(x.day))} lines={[{ values: hist.map((x) => x.value), color: "var(--color-primary)", label: "Comptes", area: true }]} forecast={fc} />
        </Card>
        <Card title="Membres actifs par jour" sub="Connexion, message ou demande dans la journée">
          <LineChart labels={d.series.active.map((x) => shortDay(x.day))} lines={[{ values: d.series.active.map((x) => x.value), color: "var(--color-accent)", label: "Actifs", area: true }]} />
        </Card>
      </div>
      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Card title="Quand les Moments ont lieu" sub="Heure de Paris"><Bars rows={d.slots} color="var(--color-accent)" /></Card>
        <Card title="Origine des comptes" sub="Liens suivis (pubs, posts) et invitations"><Bars rows={d.origin} suffix={(v, t) => `${Math.round((v / t) * 100)} %`} /></Card>
        <Card title="Profils" sub="Part des comptes">
          <Bars rows={[{ label: "Selfie certifié", value: k.certified, note: `${k.certified} %` }, { label: "Instagram renseigné", value: k.withInstagram, note: `${k.withInstagram} %` }, { label: "Photo et bio", value: k.withBio, note: `${k.withBio} %` }]} />
        </Card>
        <Card title="Âge" sub="Comptes avec date de naissance"><Bars rows={d.ages} color="var(--color-accent)" suffix={(v, t) => `${Math.round((v / t) * 100)} %`} /></Card>
        <Card title="Genre" sub="Facultatif, jamais affiché aux membres"><Bars rows={d.genders} suffix={(v, t) => `${Math.round((v / t) * 100)} %`} /></Card>
        <Card title="Exporter" sub="Tableaux complets en CSV, à ouvrir dans Excel ou Numbers">
          <div className="flex flex-wrap gap-2">
            {[["membres", "Membres"], ["moments", "Moments"], ["participations", "Participations"], ["notes", "Notes"], ["stats", "Statistiques par jour"]].map(([id, label]) => (
              <a key={id} href={`/api/bo/export/${id}`} className="btn-secondary min-h-9 px-3 text-sm">{label}.csv</a>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
