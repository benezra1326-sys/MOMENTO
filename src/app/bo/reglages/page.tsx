import Link from "next/link";
import { tierLimits } from "@/lib/premium";
import { formatPrice, priceBooks } from "@/lib/pricing";
import { INVITES_PER_MEMBER } from "@/server/invitations";
import { requireBo } from "@/server/bo/auth";
import { Card } from "@/components/bo/Charts";
import { PageHead, Pill } from "@/components/bo/Page";

export const metadata = { title: "Réglages" };
export const dynamic = "force-dynamic";

const ENV_PAGE = "https://vercel.com/avis-projects-c27a3c22/momento/settings/environment-variables";

export default async function BoSettings() {
  await requireBo("settings");
  const on = (v: boolean) => (v ? <Pill tone="ok">activé</Pill> : <Pill>désactivé</Pill>);
  const flags: [string, string, React.ReactNode, string][] = [
    ["Accès sur invitation", "Les nouveaux passent par la liste d'attente", on(process.env.INVITE_ONLY !== "false"), "INVITE_ONLY"],
    ["Paiement", "stripe = réel, simulated = tests, vide = fermé", <Pill key="b" tone="violet">{process.env.BILLING_MODE || "fermé"}</Pill>, "BILLING_MODE"],
    ["Badges « Démo » visibles", "Sinon l'app paraît réelle", on(process.env.NEXT_PUBLIC_DEMO_LABELS !== "false"), "NEXT_PUBLIC_DEMO_LABELS"],
    ["Vérification d'e-mail obligatoire", "À activer une fois les e-mails configurés", on(process.env.REQUIRE_EMAIL_VERIFICATION === "true"), "REQUIRE_EMAIL_VERIFICATION"],
    ["Assistant IA de création", "Clé Anthropic présente", on(!!process.env.ANTHROPIC_API_KEY), "ANTHROPIC_API_KEY"],
    ["Clé de l'API back-office (IA)", "Lecture des chiffres par une IA", on(!!process.env.BO_API_TOKEN), "BO_API_TOKEN"],
    ["Instagram connecté", "Stats des posts dans Marketing", on(!!process.env.IG_ACCESS_TOKEN), "IG_ACCESS_TOKEN"],
  ];
  const limits: [string, string, string][] = [
    ["Upclose+ (Europe)", `${formatPrice(priceBooks.eu.plus.month, "eur")}/mois · ${formatPrice(priceBooks.eu.plus.year, "eur")}/an`, "src/lib/pricing.ts"],
    ["Upclose+ Membre fondateur", `${formatPrice(priceBooks.eu.founderMonth, "eur")}/mois, 500 premiers par ville`, "src/lib/pricing.ts"],
    ["Black (Europe)", `${formatPrice(priceBooks.eu.black.month, "eur")}/mois · ${formatPrice(priceBooks.eu.black.year, "eur")}/an`, "src/lib/pricing.ts"],
    ["Boost à l'unité (Europe)", formatPrice(priceBooks.eu.boost, "eur"), "src/lib/pricing.ts"],
    ["Autres pays", "4 zones, prix en monnaie locale", "src/lib/pricing.ts"],
    ["Invitations par membre", String(INVITES_PER_MEMBER), "INVITES_PER_MEMBER"],
    ["Dispos actives (gratuit)", String(tierLimits.free.activeAvailabilities), "dans le code"],
    ["Moments à venir (gratuit)", String(tierLimits.free.activeMoments), "dans le code"],
    ["Assistant IA, limite anti-abus sur 30 j (gratuit / payant)", `${tierLimits.free.aiPer30Days} / ${tierLimits.plus.aiPer30Days}`, "dans le code"],
  ];
  return (
    <>
      <PageHead title="Réglages" sub={<>Ces valeurs se changent dans les variables Vercel, puis un redéploiement. <a className="text-accent" href={ENV_PAGE} target="_blank" rel="noopener noreferrer">Ouvrir les variables Vercel ↗</a></>} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Fonctions">
          <div className="divide-y divide-border">
            {flags.map(([label, help, value, env]) => (
              <div key={env} className="flex items-center justify-between gap-3 py-2.5 text-sm"><span><b>{label}</b><span className="block text-[13px] text-muted">{help} · <code>{env}</code></span></span>{value}</div>
            ))}
          </div>
        </Card>
        <Card title="Prix et quotas">
          <div className="divide-y divide-border">
            {limits.map(([label, value, env]) => (
              <div key={label} className="flex items-center justify-between gap-3 py-2.5 text-sm"><span><b>{label}</b><span className="block text-[13px] text-muted"><code>{env}</code></span></span><b className="whitespace-nowrap">{value}</b></div>
            ))}
          </div>
        </Card>
        <Card title="Équipe" sub="Les accès au back-office (identifiant, mot de passe, rôle) se gèrent dans Équipe.">
          <Link href="/bo/equipe" className="btn-secondary">Gérer les accès de l&apos;équipe</Link>
        </Card>
      </div>
    </>
  );
}
