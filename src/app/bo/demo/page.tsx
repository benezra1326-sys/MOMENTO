import { prisma } from "@/lib/db";
import { requireBo } from "@/server/bo/auth";
import { Card, Kpi } from "@/components/bo/Charts";
import { ActionButton } from "@/components/bo/ActionButton";
import { PageHead } from "@/components/bo/Page";

export const metadata = { title: "Contenu démo" };
export const dynamic = "force-dynamic";

export default async function BoDemo() {
  await requireBo("settings");
  const now = new Date();
  const users = await prisma.user.count({ where: { isDemo: true } });
  const moments = await prisma.moment.findMany({ where: { isDemo: true }, select: { city: true, status: true, startsAt: true, cancelReason: true } });
  const dispos = await prisma.availability.findMany({ where: { isDemo: true }, select: { city: true, hidden: true, endsAt: true } });
  const cities = [...new Set([...moments.map((m) => m.city), ...dispos.map((d) => d.city)])].filter(Boolean).sort();
  const visible = moments.filter((m) => m.status === "PUBLISHED");
  const hidden = moments.filter((m) => m.cancelReason === "bo:demo-masque").length + dispos.filter((d) => d.hidden).length;
  return (
    <>
      <PageHead title="Contenu démo" sub="Profils, Moments et dispos d'exemple. Masquer est réversible : rien n'est supprimé." />
      <div className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Kpi label="Profils démo" value={String(users)} />
        <Kpi label="Moments démo visibles" value={String(visible.length)} hint={`${visible.filter((m) => m.startsAt > now).length} à venir`} />
        <Kpi label="Dispos démo visibles" value={String(dispos.filter((d) => !d.hidden && d.endsAt > now).length)} />
        <Kpi label="Éléments masqués" value={String(hidden)} />
      </div>
      <Card title="Par ville" sub="Quand une ville a assez de vrais Moments, masque son contenu démo.">
        <div className="divide-y divide-border">
          {cities.map((city) => {
            const mv = visible.filter((m) => m.city === city).length;
            const dv = dispos.filter((d) => d.city === city && !d.hidden).length;
            const mh = moments.filter((m) => m.city === city && m.cancelReason === "bo:demo-masque").length + dispos.filter((d) => d.city === city && d.hidden).length;
            return (
              <div key={city} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <span><b>{city}</b> <span className="text-muted">· {mv} Moments, {dv} dispos visibles{mh ? ` · ${mh} masqués` : ""}</span></span>
                <div className="flex gap-2">
                  {mv + dv > 0 && <ActionButton url="/api/bo/demo" body={{ action: "hide", city }} label="Masquer" confirm={`Masquer le contenu démo de ${city} ?`} done="Masqué" />}
                  {mh > 0 && <ActionButton url="/api/bo/demo" body={{ action: "show", city }} label="Réafficher" done="Réaffiché" />}
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4">
          <ActionButton url="/api/bo/demo" body={{ action: "hide" }} label="Tout masquer" tone="danger" confirm="Masquer tout le contenu démo, partout ? Tu pourras le réafficher." done="Tout masqué" />
          <ActionButton url="/api/bo/demo" body={{ action: "show" }} label="Tout réafficher" done="Réaffiché" />
        </div>
      </Card>
    </>
  );
}
