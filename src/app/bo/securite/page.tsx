import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireBo } from "@/server/bo/auth";
import { Kpi } from "@/components/bo/Charts";
import { dateFr, Empty, PageHead, Pill, Tabs } from "@/components/bo/Page";

export const metadata = { title: "Sécurité et journal" };
export const dynamic = "force-dynamic";

const LABEL: Record<string, [string, "ok" | "warn" | "bad" | "muted" | "violet"]> = {
  "security.login_failed": ["Connexion refusée", "warn"],
  "security.rate_limited": ["Blocage anti-abus", "warn"],
  "security.origin_refused": ["Requête d'un autre site refusée", "warn"],
  "security.admin_denied": ["Accès admin refusé", "bad"],
  "security.token_invalid": ["Lien invalide ou expiré", "muted"],
  "security.payment_simulation_denied": ["Paiement test refusé", "muted"],
  "security.login_demo_blocked": ["Connexion démo bloquée", "warn"],
  "bo.login": ["Entrée dans le back-office", "ok"],
  "bo.login_failed": ["Code back-office faux", "bad"],
  "bo.member.suspend": ["Membre suspendu", "violet"], "bo.member.reactivate": ["Membre réactivé", "violet"], "bo.member.ban": ["Membre banni", "violet"], "bo.member.grant": ["Accès donné", "violet"], "bo.member.revoke": ["Accès retiré", "violet"], "bo.member.gift": ["Abonnement offert", "violet"], "bo.member.note": ["Note interne", "muted"],
  "bo.moment.cancel": ["Moment retiré", "violet"], "bo.moment.restore": ["Moment rétabli", "violet"],
  "bo.access.bulk_grant": ["Demandes acceptées (lot)", "violet"], "bo.access.bulk_decline": ["Demandes refusées (lot)", "violet"],
  "bo.demo.hide": ["Contenu démo masqué", "violet"], "bo.demo.show": ["Contenu démo réaffiché", "violet"],
  "bo.api.read": ["Lecture par l'API (IA)", "muted"],
  "access.grant": ["Demande d'entrée acceptée", "violet"], "access.decline": ["Demande d'entrée refusée", "violet"], "access.revoke": ["Accès retiré", "violet"],
};

export default async function BoSecurity({ searchParams }: { searchParams: Promise<{ vue?: string }> }) {
  await requireBo("settings");
  const view = (await searchParams).vue ?? "tout";
  const where =
    view === "securite" ? { action: { startsWith: "security." } } :
    view === "equipe" ? { OR: [{ action: { startsWith: "bo." } }, { action: { startsWith: "access." } }], NOT: [{ action: { startsWith: "bo.totp" } }, { action: { startsWith: "bo.reset" } }] } :
    { OR: [{ action: { startsWith: "security." } }, { action: { startsWith: "bo." } }, { action: { startsWith: "access." } }], NOT: [{ action: { startsWith: "bo.totp" } }, { action: { startsWith: "bo.reset" } }] };
  const events = await prisma.auditEvent.findMany({ where, orderBy: { createdAt: "desc" }, take: 200 });
  const week = new Date(Date.now() - 7 * 86_400_000);
  const counts = await prisma.auditEvent.groupBy({ by: ["action"], where: { action: { startsWith: "security." }, createdAt: { gte: week } }, _count: { _all: true } });
  const c = (a: string) => counts.find((x) => x.action === `security.${a}`)?._count._all ?? 0;
  const actorIds = [...new Set(events.map((e) => e.actorId).filter((id) => id !== "system"))];
  const actors = await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, username: true } });
  const team = await prisma.boAccount.findMany({ where: { id: { in: actorIds } }, select: { id: true, username: true } });
  const actorName = new Map(actors.map((a) => [a.id, a.username]));
  const teamName = new Map(team.map((a) => [a.id, a.username]));
  return (
    <>
      <PageHead title="Sécurité et journal" sub="Tout ce qui se passe de sensible, et chaque action de l'équipe (ou de l'IA).">
        <Tabs items={[{ href: "/bo/securite", label: "Tout", active: view === "tout" }, { href: "/bo/securite?vue=securite", label: "Alertes de sécurité", active: view === "securite" }, { href: "/bo/securite?vue=equipe", label: "Actions de l'équipe", active: view === "equipe" }]} />
      </PageHead>
      <div className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Kpi label="Connexions refusées (7 j)" value={String(c("login_failed"))} />
        <Kpi label="Blocages anti-abus (7 j)" value={String(c("rate_limited"))} />
        <Kpi label="Accès admin refusés (7 j)" value={String(c("admin_denied"))} />
        <Kpi label="Requêtes d'autres sites (7 j)" value={String(c("origin_refused"))} />
      </div>
      {events.length === 0 ? <Empty>Rien à signaler.</Empty> : (
        <div className="overflow-x-auto rounded-3xl bg-surface">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-[13px] text-muted"><tr className="border-b border-border"><th className="px-4 py-3 font-medium">Quand</th><th className="px-3 font-medium">Événement</th><th className="px-3 font-medium">Par</th><th className="px-3 font-medium">Détail</th></tr></thead>
            <tbody>
              {events.map((e) => {
                const [label, tone] = LABEL[e.action] ?? [e.action, "muted" as const];
                const who = e.actorId === "system" ? "système" : actorName.get(e.actorId);
                return (
                  <tr key={e.id} className="border-b border-border last:border-0">
                    <td className="whitespace-nowrap px-4 py-2 tabular-nums text-muted">{dateFr(e.createdAt, true)}</td>
                    <td className="px-3 py-2"><Pill tone={tone}>{label}</Pill></td>
                    <td className="px-3 py-2">{teamName.has(e.actorId) ? <span>{teamName.get(e.actorId)} <span className="text-muted">(équipe)</span></span> : who ? (e.actorId === "system" ? who : <Link href={`/bo/membres/${e.actorId}`} className="text-accent">@{who}</Link>) : "—"}</td>
                    <td className="px-3 py-2 text-ink-2">{e.targetType === "user" || e.targetType === "User" ? <Link href={`/bo/membres/${e.targetId}`} className="text-accent">fiche</Link> : null} {e.note}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
