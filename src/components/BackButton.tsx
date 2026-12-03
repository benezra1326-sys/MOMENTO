"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useT } from "./I18nProvider";

/** Retour à la page précédente, ou au feed si on est arrivé directement ici. */
export function BackButton({ fallback = "/", label = "Retour" }: { fallback?: string; label?: string }) {
  const router = useRouter();
  const t = useT();
  return (
    <button
      type="button"
      onClick={() => (window.history.length > 1 ? router.back() : router.push(fallback))}
      className="mb-3 inline-flex h-10 items-center gap-1.5 rounded-xl bg-surface-2 pl-2.5 pr-3.5 text-sm font-bold text-ink transition-transform active:scale-95"
    >
      <ArrowLeft size={16} aria-hidden /> {t(label)}
    </button>
  );
}
