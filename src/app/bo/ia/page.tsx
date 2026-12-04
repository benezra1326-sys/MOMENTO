import { prisma } from "@/lib/db";
import { requireBo } from "@/server/bo/auth";
import { API_RESOURCES } from "@/server/bo/data";
import { Card } from "@/components/bo/Charts";
import { dateFr, PageHead, Pill } from "@/components/bo/Page";

export const metadata = { title: "IA et API" };
export const dynamic = "force-dynamic";

const RIGHTS: [string, string, "ok" | "warn" | "bad"][] = [
  ["Tout lire : chiffres, historique, membres, Moments, notes, journal", "autorisé (API de lecture)", "ok"],
  ["Préparer résumés, analyses et prévisions", "autorisé", "ok"],
  ["Accepter ou refuser une demande d'entrée", "avec ta validation", "warn"],
  ["Suspendre, bannir, offrir un abonnement", "avec ta validation", "warn"],
  ["Retirer un Moment", "avec ta validation", "warn"],
  ["Changer prix ou réglages", "avec ta validation", "warn"],
  ["Supprimer des données", "jamais", "bad"],
];

const DESC: Record<string, string> = {
  overview: "Tous les indicateurs, séries par jour, entonnoir, prévision (paramètre ?periode=7, 30, 90 ou 365)",
  daily: "Une ligne par jour sur un an : comptes, Moments, participations, actifs, cumul",
  members: "Tous les membres (sans e-mail ni téléphone)",
  moments: "Tous les Moments avec participants, signalements et notes",
  participations: "Chaque demande ou invitation et sa réponse",
  ratings: "Toutes les notes après les Moments",
  waitlist: "Demandes d'entrée en attente",
  reports: "Signalements ouverts",
  journal: "Les 500 dernières actions et alertes",
};

export default async function BoAi() {
  await requireBo("stats");
  const base = (process.env.APP_URL || "https://upclose.world").replace(/\/$/, "");
  const calls = await prisma.auditEvent.findMany({ where: { action: "bo.api.read" }, orderBy: { createdAt: "desc" }, take: 15 });
  const ready = !!process.env.BO_API_TOKEN;
  return (
    <>
      <PageHead title="IA et API" sub="Le back-office est prêt à être piloté par une IA : elle lit tout par une API sécurisée, et chaque action passe par le journal." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Ce que l'IA aura le droit de faire" sub="Les actions sensibles restent soumises à ta validation">
          <div className="divide-y divide-border">
            {RIGHTS.map(([label, rule, tone]) => <div key={label} className="flex items-center justify-between gap-3 py-2.5 text-sm"><span>{label}</span><Pill tone={tone}>{rule}</Pill></div>)}
          </div>
        </Card>
        <Card title="API de lecture" sub={ready ? "Active. La clé est dans la variable Vercel BO_API_TOKEN." : "Pas encore de clé (variable BO_API_TOKEN)."}>
          <p className="mb-2 text-sm text-ink-2">Chaque appel envoie l&apos;en-tête <code>Authorization: Bearer &lt;clé&gt;</code>. Lecture seule.</p>
          <ul className="divide-y divide-border text-sm">
            {API_RESOURCES.map((r) => <li key={r} className="py-2"><code className="break-all text-accent">GET {base}/api/bo/v1/{r}</code><span className="block text-[13px] text-muted">{DESC[r]}</span></li>)}
          </ul>
        </Card>
        <Card title="Derniers appels de l'API" className="lg:col-span-2">
          {calls.length === 0 ? <p className="text-sm text-muted">Aucun appel pour l&apos;instant.</p> : (
            <ul className="divide-y divide-border text-sm">{calls.map((c) => <li key={c.id} className="flex justify-between gap-3 py-2"><span>{c.targetId}</span><span className="text-muted">{dateFr(c.createdAt, true)}</span></li>)}</ul>
          )}
        </Card>
      </div>
    </>
  );
}
