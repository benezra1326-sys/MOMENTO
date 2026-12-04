import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { categoryLabel } from "@/config/product";
import { requireBo } from "@/server/bo/auth";
import { ActionButton } from "@/components/bo/ActionButton";
import { dateFr, Empty, PageHead, Pill, Tabs } from "@/components/bo/Page";

export const metadata = { title: "Moments" };
export const dynamic = "force-dynamic";

export default async function BoMoments({ searchParams }: { searchParams: Promise<{ vue?: string; q?: string; demo?: string }> }) {
  await requireBo("members");
  const sp = await searchParams;
  const view = sp.vue ?? "avenir";
  const q = (sp.q ?? "").trim().slice(0, 80);
  const now = new Date();
  const and: Prisma.MomentWhereInput[] = [];
  if (sp.demo !== "1") and.push({ isDemo: false });
  if (view === "avenir") and.push({ status: "PUBLISHED", startsAt: { gte: now } });
  if (view === "passes") and.push({ status: "PUBLISHED", startsAt: { lt: now } });
  if (view === "signales") and.push({ reports: { some: {} } });
  if (view === "adultes") and.push({ isAdult: true });
  if (view === "annules") and.push({ status: "CANCELLED" });
  if (q) and.push({ OR: [{ title: { contains: q, mode: "insensitive" } }, { placeName: { contains: q, mode: "insensitive" } }, { city: { contains: q, mode: "insensitive" } }, { host: { username: { contains: q.replace(/^@/, ""), mode: "insensitive" } } }] });
  const moments = await prisma.moment.findMany({
    where: { AND: and },
    orderBy: { startsAt: view === "avenir" ? "asc" : "desc" },
    take: 100,
    select: { id: true, title: true, startsAt: true, city: true, placeName: true, capacity: true, status: true, isAdult: true, isDemo: true, category: true, host: { select: { id: true, name: true, username: true } }, _count: { select: { reports: true, memberships: { where: { status: "ACCEPTED" } } } } },
  });
  const tab = (id: string, label: string) => ({ href: `/bo/moments?vue=${id}${sp.demo === "1" ? "&demo=1" : ""}`, label, active: view === id });
  return (
    <>
      <PageHead title="Moments" sub="Tous les Moments, avec leur hôte, leurs places et leurs signalements.">
        <Tabs items={[tab("avenir", "À venir"), tab("passes", "Passés"), tab("signales", "Signalés"), tab("adultes", "18+"), tab("annules", "Annulés")]} />
      </PageHead>
      <form className="mb-3 flex flex-wrap gap-2" action="/bo/moments">
        <input type="hidden" name="vue" value={view} />
        <input name="q" defaultValue={q} placeholder="Titre, lieu, ville ou pseudo de l'hôte" className="input min-h-10 flex-[1_1_260px] py-2" />
        <label className="flex items-center gap-2 text-sm text-ink-2"><input type="checkbox" name="demo" value="1" defaultChecked={sp.demo === "1"} className="h-4 w-4 accent-[var(--color-primary)]" /> Inclure la démo</label>
        <button className="btn-ink min-h-10 px-4 text-sm">Chercher</button>
      </form>
      {moments.length === 0 ? <Empty>Aucun Moment ici pour l&apos;instant.</Empty> : (
        <div className="overflow-x-auto rounded-3xl bg-surface">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-[13px] text-muted"><tr className="border-b border-border"><th className="px-4 py-3 font-medium">Moment</th><th className="px-3 font-medium">Hôte</th><th className="px-3 font-medium">Quand</th><th className="px-3 font-medium">Places</th><th className="px-3 font-medium">État</th><th className="px-3 font-medium" /></tr></thead>
            <tbody>
              {moments.map((m) => (
                <tr key={m.id} className="border-b border-border align-top last:border-0">
                  <td className="px-4 py-2.5"><b>{m.title}</b><div className="text-[13px] text-muted">{categoryLabel(m.category)} · {m.placeName || m.city}{m.isDemo ? " · démo" : ""}</div></td>
                  <td className="px-3 py-2.5"><Link href={`/bo/membres/${m.host.id}`} className="text-accent">@{m.host.username}</Link></td>
                  <td className="whitespace-nowrap px-3 py-2.5">{dateFr(m.startsAt, true)}</td>
                  <td className="px-3 py-2.5 tabular-nums">{m._count.memberships + 1} / {m.capacity}</td>
                  <td className="px-3 py-2.5"><div className="flex flex-wrap gap-1">{m.status === "CANCELLED" ? <Pill tone="bad">Annulé</Pill> : m.status === "DRAFT" ? <Pill>Brouillon</Pill> : <Pill tone="ok">Publié</Pill>}{m.isAdult && <Pill tone="violet">18+</Pill>}{m._count.reports > 0 && <Pill tone="warn">{m._count.reports} signalement{m._count.reports > 1 ? "s" : ""}</Pill>}</div></td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="flex flex-wrap justify-end gap-2">
                      <a href={`${(process.env.APP_URL || "https://upclose.world").replace(/\/$/, "")}/moments/${m.id}`} target="_blank" rel="noopener noreferrer" className="btn-secondary min-h-9 px-3 text-sm">Voir</a>
                      {m.status === "CANCELLED" ? <ActionButton url={`/api/bo/moments/${m.id}`} body={{ action: "restore" }} label="Rétablir" done="Rétabli" /> : <ActionButton url={`/api/bo/moments/${m.id}`} body={{ action: "cancel" }} label="Retirer" tone="danger" ask="Pourquoi le retirer ?" done="Retiré" />}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
