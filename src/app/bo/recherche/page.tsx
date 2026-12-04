import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireBo } from "@/server/bo/auth";
import { Card } from "@/components/bo/Charts";
import { dateFr, Empty, PageHead } from "@/components/bo/Page";
import { accessPill } from "@/components/bo/Pills";

export const metadata = { title: "Recherche" };
export const dynamic = "force-dynamic";

export default async function BoSearch({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireBo("members");
  const q = ((await searchParams).q ?? "").trim().slice(0, 80);
  const h = q.replace(/^@/, "");
  const users = q ? await prisma.user.findMany({ where: { status: { not: "DELETED" }, OR: [{ name: { contains: q, mode: "insensitive" } }, { username: { contains: h, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }, { instagram: { contains: h, mode: "insensitive" } }] }, take: 20, orderBy: { createdAt: "desc" }, select: { id: true, name: true, username: true, city: true, isDemo: true, status: true, accessStatus: true, waitlistAppliedAt: true } }) : [];
  const moments = q ? await prisma.moment.findMany({ where: { OR: [{ title: { contains: q, mode: "insensitive" } }, { placeName: { contains: q, mode: "insensitive" } }, { id: q }] }, take: 20, orderBy: { startsAt: "desc" }, select: { id: true, title: true, startsAt: true, city: true, isDemo: true, host: { select: { username: true } } } }) : [];
  return (
    <>
      <PageHead title="Recherche" sub={q ? `Résultats pour « ${q} »` : "Tape un nom, un pseudo, un e-mail, un numéro, un Instagram ou un titre de Moment."} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={`Membres (${users.length})`}>
          {users.length === 0 ? <Empty>Aucun membre.</Empty> : <ul className="divide-y divide-border text-sm">{users.map((u) => <li key={u.id} className="flex items-center justify-between gap-2 py-2"><Link href={`/bo/membres/${u.id}`} className="text-accent">{u.name} @{u.username}{u.isDemo ? " · démo" : ""}</Link><span className="flex items-center gap-2 text-muted">{u.city}{accessPill(u)}</span></li>)}</ul>}
        </Card>
        <Card title={`Moments (${moments.length})`}>
          {moments.length === 0 ? <Empty>Aucun Moment.</Empty> : <ul className="divide-y divide-border text-sm">{moments.map((m) => <li key={m.id} className="flex justify-between gap-2 py-2"><Link href={`/bo/moments?q=${encodeURIComponent(m.title)}${m.isDemo ? "&demo=1&vue=tous" : "&vue=tous"}`} className="text-accent">{m.title}</Link><span className="text-muted">@{m.host.username} · {dateFr(m.startsAt)}</span></li>)}</ul>}
        </Card>
      </div>
    </>
  );
}
