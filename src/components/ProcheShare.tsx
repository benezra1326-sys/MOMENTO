"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, HeartHandshake, Loader2, Send } from "lucide-react";
import { api } from "@/lib/client";
import { useT } from "./I18nProvider";

const untilOptions = [
  { hours: 0, label: "À la fin du Moment" },
  { hours: 1, label: "1 h après la fin" },
  { hours: 3, label: "3 h après la fin" },
];

/**
 * « Prévenir un proche » : un lien privé qui dit où je suis, avec qui et jusqu'à quelle heure.
 * Partage natif (WhatsApp, SMS…) si le téléphone le permet, sinon copie du lien.
 */
export function ProcheShare({ momentId, title }: { momentId: string; title: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [hours, setHours] = useState(0);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setBusy(true);
    setError(null);
    const res = await api<{ path: string }>("/api/proches/partage", { body: { momentId, extraHours: hours } });
    setBusy(false);
    if (!res.ok) return setError(res.error.message);
    const url = new URL(res.data.path, window.location.origin).toString();
    setLink(url);
    await send(url);
  }

  async function send(url: string) {
    const text = t("Je suis à « {title} » avec Upclose. Voici où, avec qui et jusqu'à quelle heure :", { title });
    if (navigator.share) {
      try {
        await navigator.share({ title: t("Mon Moment Upclose"), text, url });
        return;
      } catch {
        /* annulé : le lien reste affiché pour le copier */
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* le lien reste affiché */
    }
  }

  if (!open) {
    return (
      <button type="button" className="btn-secondary w-full" onClick={() => setOpen(true)}>
        <HeartHandshake size={18} aria-hidden /> {t("Prévenir un proche")}
      </button>
    );
  }

  return (
    <div className="card space-y-3 p-4">
      <p className="flex items-center gap-2 font-semibold"><HeartHandshake size={18} className="text-accent" aria-hidden /> {t("Prévenir un proche")}</p>
      <p className="text-sm text-muted">{t("Ton proche reçoit un lien privé : le lieu, l'heure, l'hôte et les participants. Pas besoin de compte pour l'ouvrir.")}</p>
      {!link ? (
        <>
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium">{t("Le lien reste actif")}</legend>
            <div className="flex flex-wrap gap-2">
              {untilOptions.map((o) => (
                <button key={o.hours} type="button" aria-pressed={hours === o.hours} onClick={() => setHours(o.hours)} className={`chip ${hours === o.hours ? "chip-active" : ""}`}>
                  {t(o.label)}
                </button>
              ))}
            </div>
          </fieldset>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary flex-1" onClick={() => setOpen(false)} disabled={busy}>{t("Annuler")}</button>
            <button type="button" className="btn-primary flex-[2]" onClick={create} disabled={busy}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} {t("Envoyer le lien")}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="break-all rounded-xl bg-surface-2/60 px-3 py-2 text-sm">{link}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary flex-1" onClick={() => send(link)}>
              {copied ? <Check size={16} /> : <Send size={16} />} {copied ? t("Lien copié") : t("Envoyer à nouveau")}
            </button>
            <Link href="/proches" className="btn-secondary flex-1">{t("Mes proches")}</Link>
          </div>
        </>
      )}
    </div>
  );
}
