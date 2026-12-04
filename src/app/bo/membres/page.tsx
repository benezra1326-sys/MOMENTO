import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireBo } from "@/server/bo/auth";
import { ago, Empty, PageHead } from "@/components/bo/Page";
import { accessPill, planPill } from "@/components/bo/Pills";

export const metadata = { title: "Membres" };
export const dynamic = "force-dynamic";

const PAGE = 50;

export default async function BoMembers({ searchParams }: { searchParams: Promise<{ q?: string; statut?: string; offre?: string; demo?: string; page?: string }> }) {
  await requireBo("members");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const page = Math.max(1, Number(sp.page) || 1);
  const now = new Date();
  const and: Prisma.UserWhereInput[] = [{ status: { not: "DELETED" } }];
  if (sp.demo !== "1") and.push({ isDemo: false });
  if (q) and.push({ OR: [{ name: { contains: q, mode: "insensitive" } }, { username: { contains: q.replace(/^@/, ""), mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }, { instagram: { contains: q.replace(/^@/, ""), mode: "insensitive" } }, { city: { contains: q, mode: "insensitive" } }] });
  if (sp.statut === "membre") and.push({ accessStatus: "MEMBER", status: "ACTIVE" });
  if (sp.statut === "attente") and.push({ accessStatus: "WAITLIST" });
  if (sp.statut === "suspendu") and.push({ status: "SUSPENDED" });
  if (sp.statut === "retire") and.push({ accessStatus: "DECLINED" });
  if (sp.statut === "certifie") and.push({ photoVerifiedAt: { not: null } });
  if (sp.offre === "gratuit") and.push({ OR: [{ premiumUntil: null }, { premiumUntil: { lt: now } }] });
  if (sp.offre === "plus") and.push({ premiumUntil: { gt: now }, NOT: { premiumPlan: "black" } });
  if (sp.offre === "black") and.push({ premiumUntil: { gt: now }, premiumPlan: "black" });
  const where = { AND: and };
  const total = await prisma.user.count({ where });
  const users = await prisma.user.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * PAGE,
    take: PAGE,
    select: { id: true, name: true, username: true, city: true, photoUrl: true, status: true, accessStatus: true, waitlistAppliedAt: true, premiumUntil: true, premiumPlan: true, premiumSource: true, photoVerifiedAt: true, instagram: true, createdAt: true, isDemo: true, role: true, _count: { select: { hostedMoments: true, memberships: true, ratingsGot: true } } },
  });
  const params = (extra: Record<string, string>) => {
    const u = new URLSearchParams({ ...(q ? { q } : {}), ...(sp.statut ? { statut: sp.statut } : {}), ...(sp.offre ? { offre: sp.offre } : {}), ...(sp.demo ? { demo: sp.demo } : {}), ...extra });
    return `/bo/membres?${u}`;
  };
  return (
    <>
      <PageHead title="Membres" sub={`${total.toLocaleString("fr-FR")} compte${total > 1 ? "s" : ""}${sp.demo === "1" ? ", démo compris" : ""}`}>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/api/bo/export/membres" className="btn-secondary min-h-9 px-3 text-sm">Exporter en CSV</a>
      </PageHead>
      <form className="mb-3 flex flex-wrap gap-2" action="/bo/membres">
        <input name="q" defaultValue={q} placeholder="Nom, pseudo, e-mail, téléphone, Instagram, ville" className="input min-h-10 flex-[1_1_260px] py-2" />
        <select name="statut" defaultValue={sp.statut ?? ""} className="input min-h-10 w-auto py-2">
          <option value="">Tous les statuts</option><option value="membre">Membres</option><option value="attente">Liste d&apos;attente</option><option value="certifie">Certifiés</option><option value="suspendu">Suspendus</option><option value="retire">Accès retiré</option>
        </select>
        <select name="offre" defaultValue={sp.offre ?? ""} className="input min-h-10 w-auto py-2">
          <option value="">Toutes les offres</option><option value="gratuit">Gratuit</option><option value="plus">Upclose+</option><option value="black">Black</option>
        </select>
        <label className="flex items-center gap-2 text-sm text-ink-2"><input type="checkbox" name="demo" value="1" defaultChecked={sp.demo === "1"} className="h-4 w-4 accent-[var(--color-primary)]" /> Inclure la démo</label>
        <button className="btn-ink min-h-10 px-4 text-sm">Filtrer</button>
      </form>
      {users.length === 0 ? (
        <Empty>Aucun compte ne correspond.</Empty>
      ) : (
        <div className="overflow-x-auto rounded-3xl bg-surface">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-[13px] text-muted">
              <tr className="border-b border-border">
                <th className="px-4 py-3 font-medium">Membre</th><th className="px-3 font-medium">Ville</th><th className="px-3 font-medium">Statut</th><th className="px-3 font-medium">Offre</th><th className="px-3 font-medium">Organisés</th><th className="px-3 font-medium">Participations</th><th className="px-3 font-medium">Inscrit</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-border last:border-0 hover:bg-surface-2/60">
                  <td className="px-4 py-2.5">
                    <Link href={`/bo/membres/${u.id}`} className="flex items-center gap-2.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {u.photoUrl ? <img src={u.photoUrl} alt="" className="h-8 w-8 rounded-full object-cover" /> : <span className="grid h-8 w-8 place-items-center rounded-full bg-surface-2 text-xs font-bold">{u.name[0]}</span>}
                      <span className="min-w-0"><b className="block truncate">{u.name}{u.photoVerifiedAt ? " ✓" : ""}</b><span className="text-muted">@{u.username}{u.isDemo ? " · démo" : ""}{u.role === "ADMIN" ? " · admin" : ""}</span></span>
                    </Link>
                  </td>
                  <td className="px-3">{u.city || "—"}</td>
                  <td className="px-3">{accessPill(u)}</td>
                  <td className="px-3">{planPill(u)}</td>
                  <td className="px-3 tabular-nums">{u._count.hostedMoments}</td>
                  <td className="px-3 tabular-nums">{u._count.memberships}</td>
                  <td className="whitespace-nowrap px-3 text-muted">{ago(u.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {total > PAGE && (
        <div className="mt-4 flex items-center justify-center gap-3 text-sm">
          {page > 1 && <Link href={params({ page: String(page - 1) })} className="btn-secondary min-h-9 px-3">← Précédents</Link>}
          <span className="text-muted">Page {page} sur {Math.ceil(total / PAGE)}</span>
          {page * PAGE < total && <Link href={params({ page: String(page + 1) })} className="btn-secondary min-h-9 px-3">Suivants →</Link>}
        </div>
      )}
    </>
  );
}
