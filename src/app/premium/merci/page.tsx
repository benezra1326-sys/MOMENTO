"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { api } from "@/lib/client";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useT } from "@/components/I18nProvider";

function Confirm() {
  const t = useT();
  const params = useSearchParams();
  const sessionId = params.get("session_id") ?? "";
  // Paiement simulé ou changement d'offre : on vérifie l'offre réelle du compte, l'adresse seule ne suffit pas.
  const simulated = params.get("test") === "1" || params.get("change") === "1";
  const black = params.get("offre") === "black";
  const boost = params.get("achat") === "boost";
  const raw = params.get("retour");
  const retour = raw && /^\/(?!\/)[A-Za-z0-9\-_/]*$/.test(raw) ? raw : null;
  const [state, setState] = useState<"loading" | "ok" | "pending" | "error">("loading");
  const [error, setError] = useState("");
  const [hasDraft, setHasDraft] = useState(false);
  useEffect(() => {
    let live = true;
    if (simulated) {
      fetch("/api/billing/confirm", { cache: "no-store" })
        .then((r) => r.json())
        .then((res) => {
          if (!live) return;
          const want = black ? "black" : "plus";
          if (boost) setState(res?.ok && res.data.boostCredits > 0 ? "ok" : "pending");
          else setState(res?.ok && res.data.premium && (res.data.tier === want || res.data.tier === "black") ? "ok" : "pending");
        })
        .catch(() => live && setState("pending"));
      return () => {
        live = false;
      };
    }
    api<{ premium: boolean; boost?: boolean }>("/api/billing/confirm", { body: { sessionId } }).then((res) => {
      if (!live) return;
      if (!res.ok) {
        setState("error");
        setError(res.error.message);
      } else setState((boost ? res.data.boost : res.data.premium) ? "ok" : "pending");
    });
    return () => {
      live = false;
    };
  }, [sessionId, simulated, black, boost]);
  // « Retrouver mon brouillon » seulement si ce Moment est vraiment un brouillon.
  useEffect(() => {
    const id = retour?.match(/^\/moments\/([^/]+)/)?.[1];
    if (!id || id === "nouveau") return;
    let live = true;
    api<{ moment: { phase?: string; status?: string } }>(`/api/moments/${id}`, { method: "GET" }).then((res) => {
      if (live && res.ok) setHasDraft(res.data.moment?.status === "DRAFT" || res.data.moment?.phase === "draft");
    });
    return () => {
      live = false;
    };
  }, [retour]);
  return (
    <section className="card mx-auto max-w-md space-y-4 p-6 text-center">
      {state === "loading" && <p className="flex items-center justify-center gap-2 text-muted"><Loader2 size={18} className="animate-spin" /> Vérification du paiement…</p>}
      {state === "ok" && (
        <>
          <CheckCircle2 size={40} className="mx-auto text-success" />
          <h1 className="font-display text-2xl">{boost ? "Ton boost est prêt" : "C'est activé"}</h1>
          <p className="text-ink-2">
            {boost
              ? "Ouvre ton Moment et touche « Booster » : il passe en tête du fil pendant 24 h."
              : black
                ? "Bienvenue dans Upclose Black. Tes avantages sont actifs tout de suite."
                : "Tes avantages sont actifs tout de suite."}
          </p>
          {black && !boost && (
            <div className="space-y-3 text-left">
              <ThemeToggle black={false} />
              <div className="grid grid-cols-2 gap-2 text-sm">
                <Link href="/vues" className="btn-secondary">Qui a vu mes Moments</Link>
                <Link href="/pour-toi" className="btn-secondary">Moments pour toi</Link>
              </div>
            </div>
          )}
          {retour ? (
            <Link href={retour} className="btn-primary">{retour.startsWith("/moments/") ? (hasDraft ? t("Retrouver mon brouillon") : t("Voir mon Moment")) : t("Reprendre où j'en étais")}</Link>
          ) : (
            <Link href="/creer" className="btn-primary">Créer un Moment</Link>
          )}
        </>
      )}
      {state === "pending" && <p className="text-ink-2">{simulated ? (boost ? "Aucun boost n'a été trouvé sur ton compte." : t("Aucun abonnement actif n'a été trouvé sur ton compte.")) : t("Le paiement n'est pas encore confirmé. Recharge cette page dans un instant.")}</p>}
      {state === "error" && <p role="alert" className="text-danger">{error}</p>}
      <p><Link href="/premium" className="text-sm text-muted underline-offset-2 hover:underline">Voir mon abonnement</Link></p>
    </section>
  );
}

export default function PremiumThanksPage() {
  return (
    <Suspense>
      <Confirm />
    </Suspense>
  );
}
