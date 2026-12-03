"use client";

import { useState } from "react";
import { Check, Copy, Loader2, Share2, Ticket, X } from "lucide-react";
import { api } from "@/lib/client";
import { useT } from "./I18nProvider";

type Inv = { id: string; code: string; url: string; note: string; createdAt: string; usedAt: string | null; usedBy: { name: string; username: string; photoUrl: string | null } | null };
export type MyInvites = { unlimited: boolean; total: number | null; remaining: number | null; frozen: boolean; invitations: Inv[] };

/** « Mes invitations » : 3 liens personnels à usage unique (illimités pour l'équipe). */
export function MyInvitations({ initial, admin = false }: { initial: MyInvites; admin?: boolean }) {
  const t = useT();
  const [d, setD] = useState(initial);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const canCreate = !d.frozen && (d.unlimited || (d.remaining ?? 0) > 0);

  async function create() {
    setBusy(true);
    setError(null);
    const res = await api<{ id: string; code: string; url: string }>("/api/me/parrainage", { body: { note } });
    setBusy(false);
    if (!res.ok) return setError(res.error.message);
    const inv: Inv = { ...res.data, note, createdAt: new Date().toISOString(), usedAt: null, usedBy: null };
    setD((p) => ({ ...p, remaining: p.remaining === null ? null : p.remaining - 1, invitations: [inv, ...p.invitations] }));
    setNote("");
    share(inv);
  }

  async function share(inv: Inv) {
    const text = t("Je t'invite sur Upclose : des Moments à vivre en vrai, avec des gens sur la même longueur d'onde. Le lien ne sert qu'une fois.");
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: "Upclose", text, url: inv.url });
        return;
      } catch {
        // Partage annulé : on copie le lien à la place.
      }
    }
    await navigator.clipboard?.writeText(`${text} ${inv.url}`).catch(() => {});
    setCopied(inv.id);
    setTimeout(() => setCopied(null), 2500);
  }

  async function revoke(id: string) {
    const res = await api(`/api/me/parrainage/${id}`, { method: "DELETE" });
    if (!res.ok) return setError(res.error.message);
    setD((p) => ({ ...p, remaining: p.remaining === null ? null : p.remaining + 1, invitations: p.invitations.filter((i) => i.id !== id) }));
  }

  return (
    <section id="invitations" className="card scroll-mt-20 space-y-4 p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent"><Ticket size={22} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl">{admin ? t("Inviter directement") : t("Mes invitations")}</h2>
          <p className="text-sm text-muted">
            {admin
              ? t("Invitations illimitées pour l'équipe : la personne entre sans passer par la liste d'attente.")
              : t("Upclose s'ouvre sur invitation pour garder la confiance. Invite des gens que tu connais vraiment : tu réponds de tes invités.")}
          </p>
        </div>
        {!d.unlimited && <span className="pill shrink-0 bg-accent/15 text-sm font-semibold">{t("{n} sur {total}", { n: d.remaining ?? 0, total: d.total ?? 0 })}</span>}
      </div>

      {d.frozen ? (
        <p className="rounded-2xl bg-surface px-4 py-3 text-sm text-ink-2">{t("Tes invitations sont en pause pour le moment. Elles reviennent quand tout va bien avec tes Moments et tes invités.")}</p>
      ) : canCreate ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <input className="input flex-1" maxLength={60} placeholder={t("Pour qui ? (ex. Julie du padel)")} value={note} onChange={(e) => setNote(e.target.value)} aria-label={t("Pour qui ?")} />
          <button type="button" className="btn-primary" disabled={busy} onClick={create}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Share2 size={16} aria-hidden />} {t("Créer un lien")}
          </button>
        </div>
      ) : (
        <p className="text-sm text-muted">{t("Tu as utilisé toutes tes invitations. Un lien pas encore utilisé peut être annulé pour en récupérer une.")}</p>
      )}
      {error && <p role="alert" className="field-error">{error}</p>}

      {d.invitations.length > 0 && (
        <ul className="divide-y divide-border">
          {d.invitations.map((i) => (
            <li key={i.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{i.usedBy ? i.usedBy.name : i.note || t("Lien d'invitation")}</p>
                <p className="truncate text-xs text-muted">{i.usedBy ? <>@{i.usedBy.username} · {t("a rejoint Upclose")}</> : <span className="font-mono tracking-wider">{i.code}</span>}</p>
              </div>
              {i.usedBy ? (
                <Check size={18} className="text-success" aria-label={t("Utilisée")} />
              ) : (
                <>
                  <button type="button" className="btn-secondary !min-h-9 !px-3 text-sm" onClick={() => share(i)}>
                    {copied === i.id ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />} {copied === i.id ? t("Copié") : t("Partager")}
                  </button>
                  <button type="button" className="rounded-full p-2 text-muted hover:text-ink" onClick={() => revoke(i.id)} aria-label={t("Annuler cette invitation")}><X size={16} /></button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
