import Link from "next/link";
import { prisma } from "@/lib/db";
import { formatPrice, monthlyEurCents, priceBooks } from "@/lib/pricing";
import { requireBo } from "@/server/bo/auth";
import { Bars, Card, euros, Kpi } from "@/components/bo/Charts";
import { dateFr, Empty, PageHead, Pill } from "@/components/bo/Page";

export const metadata = { title: "Abonnements et revenus" };
export const dynamic = "force-dynamic";

const SOURCE: Record<string, string> = { stripe: "Stripe (payant)", test: "Paiement test", offert: "Offert par l'équipe" };

export default async function BoRevenue() {
  await requireBo("stats");
  const now = new Date();
  const subs = await prisma.user.findMany({
    where: { premiumUntil: { gt: now }, isDemo: false },
    orderBy: { premiumUntil: "asc" },
    select: { id: true, name: true, username: true, premiumPlan: true, premiumInterval: true, premiumSource: true, premiumUntil: true, premiumCancelAt: true, premiumPriceBook: true, premiumFounder: true },
  });
  const expired = await prisma.user.count({ where: { premiumUntil: { lt: now, gt: new Date(Date.now() - 30 * 86_400_000) }, isDemo: false } });
  const monthly = (s: (typeof subs)[number]) => monthlyEurCents(s);
  const paying = subs.filter((s) => s.premiumSource === "stripe");
  const mrr = paying.reduce((t, s) => t + monthly(s), 0);
  const cancelling = subs.filter((s) => s.premiumCancelAt);
  const mode = process.env.BILLING_MODE ?? "off";
  return (
    <>
      <PageHead title="Abonnements et revenus" sub={`Paiement : ${mode === "stripe" ? "Stripe réel" : mode === "simulated" ? "simulé (tests uniquement)" : "fermé"}. Prix en Europe : Upclose+ ${formatPrice(priceBooks.eu.plus.month, "eur")}/mois, Black ${formatPrice(priceBooks.eu.black.month, "eur")}/mois ; ailleurs, grille du pays (montants convertis en euros, approximatifs).`} />
      <div className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-5">
        <Kpi label="Revenu mensuel récurrent" value={euros(mrr)} hint="abonnements Stripe" />
        <Kpi label="Revenu annuel projeté" value={euros(mrr * 12)} />
        <Kpi label="Abonnés payants" value={String(paying.length)} hint={`${subs.length} premium au total`} />
        <Kpi label="Résiliations prévues" value={String(cancelling.length)} hint="fin de période" />
        <Kpi label="Expirés sur 30 j" value={String(expired)} />
      </div>
      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Card title="Par offre"><Bars rows={[{ label: "Upclose+", value: subs.filter((s) => s.premiumPlan !== "black").length }, { label: "Black", value: subs.filter((s) => s.premiumPlan === "black").length }]} color="var(--color-accent)" /></Card>
        <Card title="Par origine"><Bars rows={Object.entries(SOURCE).map(([k, label]) => ({ label, value: subs.filter((s) => (s.premiumSource ?? "test") === k).length }))} /></Card>
      </div>
      <Card title="Abonnements en cours" sub="Triés par date de fin">
        {subs.length === 0 ? <Empty>Aucun abonnement en cours.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-sm">
              <thead className="text-left text-[13px] text-muted"><tr className="border-b border-border"><th className="py-2 font-medium">Membre</th><th className="px-3 font-medium">Offre</th><th className="px-3 font-medium">Origine</th><th className="px-3 font-medium">Par mois</th><th className="px-3 font-medium">Jusqu&apos;au</th></tr></thead>
              <tbody>
                {subs.map((s) => (
                  <tr key={s.id} className="border-b border-border last:border-0">
                    <td className="py-2"><Link href={`/bo/membres/${s.id}`} className="text-accent">{s.name} @{s.username}</Link></td>
                    <td className="px-3">{s.premiumPlan === "black" ? "Black" : "Upclose+"} {s.premiumInterval === "year" ? "annuel" : "mensuel"}</td>
                    <td className="px-3">{SOURCE[s.premiumSource ?? "test"] ?? s.premiumSource}</td>
                    <td className="px-3 tabular-nums">{s.premiumSource === "stripe" ? euros(monthly(s)) : "—"}</td>
                    <td className="whitespace-nowrap px-3">{dateFr(s.premiumUntil)} {s.premiumCancelAt && <Pill tone="warn">résilié</Pill>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-3 text-[13px] text-muted">Remboursements et factures : <a className="text-accent" href="https://dashboard.stripe.com/" target="_blank" rel="noopener noreferrer">tableau de bord Stripe</a>. Pour offrir un abonnement, ouvre la fiche du membre.</p>
    </>
  );
}
