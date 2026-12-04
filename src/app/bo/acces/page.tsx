import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireBo } from "@/server/bo/auth";
import { membersToWatch, waitlistQueue } from "@/server/invitations";
import { Card, Kpi } from "@/components/bo/Charts";
import { PageHead } from "@/components/bo/Page";
import { WaitlistBoard } from "@/components/bo/WaitlistBoard";
import { AdminWatch } from "@/components/AdminWaitlist";

export const metadata = { title: "Accès et parrainages" };
export const dynamic = "force-dynamic";

export default async function BoAccess() {
  const viewer = await requireBo("members");
  const queue = await waitlistQueue(viewer);
  const watch = await membersToWatch(viewer);
  const monthAgo = new Date(Date.now() - 30 * 86_400_000);
  const granted = await prisma.auditEvent.count({ where: { action: { in: ["access.grant", "bo.access.bulk_grant", "bo.member.grant"] }, createdAt: { gte: monthAgo } } });
  const invitations = await prisma.invitation.findMany({ select: { usedAt: true, revokedAt: true, inviterId: true } });
  const sponsors = await prisma.user.groupBy({ by: ["invitedById"], where: { invitedById: { not: null }, isDemo: false }, _count: { _all: true }, orderBy: { _count: { invitedById: "desc" } }, take: 10 });
  const sponsorUsers = await prisma.user.findMany({ where: { id: { in: sponsors.map((s) => s.invitedById!) } }, select: { id: true, name: true, username: true } });
  const byId = new Map(sponsorUsers.map((u) => [u.id, u]));
  const used = invitations.filter((i) => i.usedAt).length;
  return (
    <>
      <PageHead title="Accès et parrainages" sub="Sans code, la personne donne au moins un réseau : un clic ouvre son profil public, sans accès au compte." />
      <div className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Kpi label="Demandes en attente" value={String(queue.items.length)} hint={queue.notApplied ? `+ ${queue.notApplied} inscrits sans demande` : ""} />
        <Kpi label="Accès donnés sur 30 j" value={String(granted)} />
        <Kpi label="Invitations créées" value={String(invitations.length)} hint={`${invitations.length ? Math.round((used / invitations.length) * 100) : 0} % utilisées`} />
        <Kpi label="Membres à surveiller" value={String(watch.length)} hint="invitations gelées" />
      </div>
      <WaitlistBoard items={queue.items} />
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Meilleurs parrains" sub="Membres qui ont fait entrer le plus de monde">
          {sponsors.length === 0 ? <p className="text-sm text-muted">Pas encore de parrainage.</p> : (
            <ol className="divide-y divide-border text-sm">
              {sponsors.map((s, i) => {
                const u = byId.get(s.invitedById!);
                return <li key={s.invitedById} className="flex justify-between py-2"><span>{i + 1}. {u ? <Link className="text-accent" href={`/bo/membres/${u.id}`}>{u.name} @{u.username}</Link> : "?"}</span><b>{s._count._all}</b></li>;
              })}
            </ol>
          )}
        </Card>
        <Card title="À surveiller" sub="Notes basses, absences ou signalements, y compris sur leurs invités. Leurs invitations sont gelées automatiquement.">
          <AdminWatch items={watch} />
        </Card>
      </div>
    </>
  );
}
