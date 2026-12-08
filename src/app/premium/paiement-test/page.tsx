"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { api } from "@/lib/client";
import { isPlanId, plans } from "@/lib/premium";
import { formatPrice, isPriceBookId, priceBooks } from "@/lib/pricing";

/** Recette : paiement simulé (BILLING_MODE=simulated), aucun débit. */
function Simulator() {
  const router = useRouter();
  const params = useSearchParams();
  const retour = params.get("retour");
  const offre = params.get("offre");
  const plan = isPlanId(offre) ? offre : "plus";
  const interval = params.get("periode") === "year" ? "year" : "month";
  const depuis = params.get("depuis");
  const reste = Number(params.get("reste")) || 0;
  const credit = Number(params.get("credit")) || 0;
  const grille = params.get("grille");
  const book = priceBooks[isPriceBookId(grille) ? grille : "eu"];
  const founder = params.get("fondateur") === "1" && plan === "plus" && interval === "month";
  const boost = params.get("achat") === "boost";
  const amount = boost ? book.boost : founder ? book.founderMonth : book[plan][interval];
  const [busy, setBusy] = useState<"success" | "failure" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(outcome: "success" | "failure") {
    setBusy(outcome);
    setError(null);
    const res = boost
      ? await api("/api/billing/simulate-boost", { body: { outcome } })
      : await api("/api/billing/simulate", { body: { outcome, plan, interval, priceBook: book.id } });
    setBusy(null);
    if (!res.ok) setError(res.error.message);
    else router.push(`/premium/merci?test=1&${boost ? "achat=boost" : `offre=${plan}`}${retour ? `&retour=${encodeURIComponent(retour)}` : ""}`);
  }

  return (
    <section className="card mx-auto max-w-md space-y-4 p-6">
      <p className="rounded-2xl bg-warn-soft px-4 py-3 text-sm text-warn">PAIEMENT SIMULÉ (recette) : aucune carte, aucun débit.</p>
      <div>
        <h1 className="font-display text-2xl">{boost ? "Boost à l'unité" : plans[plan].name}</h1>
        <p className="text-ink-2">
          {boost ? `${formatPrice(amount, book.currency)}, paiement unique` : `${formatPrice(amount, book.currency)} par ${interval === "year" ? "an" : "mois"}, sans engagement${founder ? " (prix Membre fondateur)" : ""}`}
        </p>
        {!boost && <p className="mt-2 text-sm text-muted">
          Renouvelé automatiquement chaque {interval === "year" ? "année" : "mois"} au même prix, jusqu&apos;à ce que tu résilies. Tu peux résilier à tout moment depuis la page Offres ;
          tes Moments, tes participations et leurs discussions restent accessibles.
        </p>}
      </div>
      {reste > 0 && isPlanId(depuis) && (
        <p className="rounded-2xl bg-success-soft px-4 py-3 text-sm text-success">
          Tes {reste} jours d&apos;{plans[depuis].name} restants sont convertis en {credit} jours de {plans[plan].name}, ajoutés à ta nouvelle période. Tu ne perds rien.
        </p>
      )}
      {error && <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" disabled={!!busy} onClick={() => run("success")} className="btn-primary">
          {busy === "success" ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} Simuler un succès
        </button>
        <button type="button" disabled={!!busy} onClick={() => run("failure")} className="btn-secondary">
          {busy === "failure" ? <Loader2 size={16} className="animate-spin" /> : <XCircle size={16} />} Simuler un refus
        </button>
      </div>
      <p className="text-center">
        <Link href={`/premium${retour ? `?retour=${encodeURIComponent(retour)}` : ""}`} className="text-sm text-muted underline-offset-2 hover:underline">Annuler</Link>
      </p>
    </section>
  );
}

export default function TestPaymentPage() {
  return (
    <Suspense>
      <Simulator />
    </Suspense>
  );
}
