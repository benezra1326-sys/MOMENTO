"use client";

import Link from "next/link";
import { useState } from "react";
import { BadgeCheck, Check, Clock, AtSign as Instagram, X } from "lucide-react";
import { api } from "@/lib/client";
import { useT } from "./I18nProvider";

type Item = { id: string; name: string; username: string; photoUrl: string | null; gallery: string[]; city: string; instagram: string | null; note: string; sponsorHandle: string; sponsor: { username: string; name: string; trusted: boolean } | null; appliedAt: string; age: number | null; certified: boolean; certificationPending: boolean };
type Watch = { id: string; name: string; username: string; photoUrl: string | null; sponsor: { username: string; name: string } | null; watch: boolean; reasons: string[] };

/** Demandes d'entrée : on regarde la personne (photo, vidéo, Instagram), pas son nombre d'abonnés. */
export function AdminWaitlist({ items, notApplied }: { items: Item[]; notApplied: number }) {
  const t = useT();
  const [done, setDone] = useState<Record<string, string>>({});
  async function review(id: string, approve: boolean) {
    const res = await api(`/api/admin/attente/${id}`, { body: { approve } });
    setDone((d) => ({ ...d, [id]: res.ok ? (approve ? t("Acceptée : la personne a accès à Upclose.") : t("Refusée")) : res.error.message }));
  }
  return (
    <div className="space-y-4">
      {items.length === 0 && <p className="text-sm text-muted">{t("Aucune demande en attente.")}</p>}
      {notApplied > 0 && <p className="text-xs text-muted">{t("{n} compte(s) créé(s) sans invitation n'ont pas encore envoyé leur demande.", { n: notApplied })}</p>}
      <ul className="space-y-4">
        {items.map((p) => (
          <li key={p.id} className="card space-y-3 p-4">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {p.photoUrl ? <img src={p.photoUrl} alt="" className="h-16 w-16 rounded-2xl object-cover" /> : <span className="h-16 w-16 rounded-2xl bg-surface" />}
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{p.name}{p.age !== null ? `, ${p.age}` : ""}</p>
                <p className="text-sm text-muted">@{p.username}{p.city ? ` · ${p.city}` : ""}</p>
                <p className="mt-1 flex flex-wrap gap-x-3 text-sm">
                  {p.certified ? <span className="inline-flex items-center gap-1 text-success"><BadgeCheck size={14} aria-hidden /> {t("Vérifié")}</span> : p.certificationPending ? <span className="inline-flex items-center gap-1 text-muted"><Clock size={14} aria-hidden /> {t("Vidéo à vérifier plus haut")}</span> : null}
                  {p.instagram && <a href={`https://instagram.com/${p.instagram}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-accent"><Instagram size={14} aria-hidden /> @{p.instagram}</a>}
                </p>
              </div>
            </div>
            {p.sponsorHandle && (
              <p className="text-sm">
                {p.sponsor ? (
                  <>{t("Connaît")} <Link href={`/u/${p.sponsor.username}`} className="font-semibold text-accent underline">{p.sponsor.name} @{p.sponsor.username}</Link>{p.sponsor.trusted ? ` · ${t("membre de confiance")}` : ` · ${t("invitations gelées")}`}</>
                ) : (
                  <span className="text-muted">{t("Dit connaître @{h} (aucun membre à ce nom)", { h: p.sponsorHandle })}</span>
                )}
              </p>
            )}
            {p.note && <p className="rounded-2xl bg-surface px-3 py-2 text-sm text-ink-2">« {p.note} »</p>}
            {p.gallery.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.gallery.map((g) => <img key={g} src={g} alt="" className="aspect-square w-full rounded-xl object-cover" />)}
              </div>
            )}
            {done[p.id] ? (
              <p className="text-sm font-semibold">{done[p.id]}</p>
            ) : (
              <div className="flex gap-2">
                <button type="button" className="btn-secondary flex-1" onClick={() => review(p.id, false)}><X size={16} /> {t("Refuser")}</button>
                <button type="button" className="btn-primary flex-1" onClick={() => review(p.id, true)}><Check size={16} /> {t("Accepter")}</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Membres dont les invitations sont gelées (notes, absences, signalements, invités signalés). */
export function AdminWatch({ items }: { items: Watch[] }) {
  const t = useT();
  const [done, setDone] = useState<Record<string, string>>({});
  async function revoke(id: string) {
    if (!confirm(t("Retirer l'accès à Upclose pour ce membre ?"))) return;
    const res = await api(`/api/admin/membres/${id}`, { body: {} });
    setDone((d) => ({ ...d, [id]: res.ok ? t("Accès retiré") : res.error.message }));
  }
  if (items.length === 0) return <p className="text-sm text-muted">{t("Personne à surveiller : tout va bien.")}</p>;
  return (
    <ul className="space-y-3">
      {items.map((m) => (
        <li key={m.id} className="card flex flex-wrap items-center gap-3 p-4">
          <div className="min-w-0 flex-1">
            <p className="font-semibold"><Link href={`/u/${m.username}`} className="hover:underline">{m.name}</Link> <span className="text-sm font-normal text-muted">@{m.username}</span></p>
            <p className="text-sm text-ink-2">{m.reasons.join(" · ")}</p>
            <p className="text-xs text-muted">{m.watch ? t("Invitations gelées · retrait d'accès conseillé") : t("Invitations gelées")}{m.sponsor ? ` · ${t("invité par")} @${m.sponsor.username}` : ""}</p>
          </div>
          {done[m.id] ? <p className="text-sm font-semibold">{done[m.id]}</p> : <button type="button" className={m.watch ? "btn-danger !min-h-9 text-sm" : "btn-secondary !min-h-9 text-sm"} onClick={() => revoke(m.id)}>{t("Retirer l'accès")}</button>}
        </li>
      ))}
    </ul>
  );
}
