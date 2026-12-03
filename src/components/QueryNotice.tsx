"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, X } from "lucide-react";
import { useT } from "@/components/I18nProvider";

/** Confirmations passées dans l'adresse après une action (mot de passe changé, compte supprimé). */
const notices: Record<string, Record<string, string>> = {
  "mot-de-passe": { modifie: "Ton mot de passe est changé. Tu es connecté." },
  compte: { supprime: "Ton compte a bien été supprimé. Merci d'être passé par Upclose." },
};

export function QueryNotice() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const t = useT();
  const found = Object.entries(notices).find(([k, v]) => v[params.get(k) ?? ""]);
  const text = found ? found[1][params.get(found[0])!] : null;
  const [open, setOpen] = useState(true);
  useEffect(() => {
    if (!found) return;
    // Retire le paramètre de l'adresse : un rechargement ne réaffiche pas le message.
    const rest = new URLSearchParams(params);
    rest.delete(found[0]);
    const id = setTimeout(() => router.replace(`${pathname}${rest.size ? `?${rest}` : ""}`, { scroll: false }), 6000);
    return () => clearTimeout(id);
  }, [found, params, pathname, router]);
  if (!text || !open) return null;
  return (
    <div role="status" className="mx-auto mb-4 flex max-w-2xl items-center gap-2 rounded-2xl bg-success-soft px-4 py-3 text-sm text-success">
      <CheckCircle2 size={18} className="shrink-0" />
      <span className="flex-1">{t(text)}</span>
      <button type="button" aria-label={t("Fermer")} onClick={() => setOpen(false)} className="shrink-0">
        <X size={16} />
      </button>
    </div>
  );
}
