"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { Check, Loader2, UserPlus, X } from "lucide-react";
import { api } from "@/lib/client";
import type { PersonSummary } from "@/server/types";
import { Avatar } from "./Avatar";
import { useT } from "./I18nProvider";

/** Sur le lien reçu : suivre les Moments de la personne qui l'a envoyé. */
export function FollowProcheButton({ token }: { token: string }) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function follow() {
    setBusy(true);
    setError(null);
    const res = await api("/api/proches/suivre", { body: { token } });
    setBusy(false);
    if (!res.ok) return setError(res.error.message);
    router.refresh();
  }
  return (
    <div className="space-y-2">
      <button type="button" className="btn-primary w-full" onClick={follow} disabled={busy}>
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} {t("Suivre ses Moments")}
      </button>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}

function PersonRow({ p, action }: { p: PersonSummary; action: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 py-2">
      <Link href={`/u/${p.username}`} className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar person={p} size="md" />
        <span className="min-w-0">
          <span className="block truncate font-semibold">{p.name}</span>
          <span className="block truncate text-sm text-muted">@{p.username}</span>
        </span>
      </Link>
      {action}
    </li>
  );
}

/** Mes proches (qui voit mes Moments) et ceux que je suis. */
export function ProchesManager({ mine, following }: { mine: PersonSummary[]; following: PersonSummary[] }) {
  const t = useT();
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!username.trim()) return;
    setBusy("add");
    setError(null);
    const res = await api("/api/proches", { body: { username } });
    setBusy(null);
    if (!res.ok) return setError(res.error.message);
    setUsername("");
    router.refresh();
  }

  async function remove(u: string, direction: "mine" | "following") {
    const q = direction === "mine" ? t("Retirer @{u} de tes proches ? Cette personne ne verra plus tes Moments.", { u }) : t("Ne plus suivre les Moments de @{u} ?", { u });
    if (!confirm(q)) return;
    setBusy(u);
    const res = await api("/api/proches", { method: "DELETE", body: { username: u, direction } });
    setBusy(null);
    if (!res.ok) return setError(res.error.message);
    router.refresh();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="card p-5" aria-labelledby="mine-title">
        <h2 id="mine-title" className="font-display text-xl">{t("Qui voit mes Moments")}</h2>
        <p className="mt-1 text-sm text-muted">{t("Ils voient les Moments que tu vis et prévois : le titre, l'heure, le lieu public et l'hôte. Jamais l'adresse exacte, ni les Moments 18+, privés ou sur invitation.")}</p>
        <form onSubmit={add} className="mt-4 flex gap-2">
          <label className="sr-only" htmlFor="proche-username">{t("Pseudo")}</label>
          <input id="proche-username" className="input flex-1" placeholder={t("@pseudo de ton proche")} value={username} onChange={(e) => setUsername(e.target.value)} autoCapitalize="none" autoCorrect="off" />
          <button type="submit" className="btn-primary" disabled={busy === "add" || !username.trim()}>
            {busy === "add" ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />} {t("Ajouter")}
          </button>
        </form>
        {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
        {mine.length === 0 ? (
          <p className="mt-4 text-sm text-muted">{t("Personne pour l'instant. Tu peux aussi utiliser « Prévenir un proche » sur un Moment : ton proche recevra un lien, même sans compte.")}</p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {mine.map((p) => (
              <PersonRow key={p.id} p={p} action={
                <button type="button" className="btn-ghost !min-h-9 text-sm" onClick={() => remove(p.username, "mine")} disabled={busy === p.username} aria-label={t("Retirer @{u}", { u: p.username })}>
                  <X size={16} /> {t("Retirer")}
                </button>
              } />
            ))}
          </ul>
        )}
      </section>

      <section className="card p-5" aria-labelledby="following-title">
        <h2 id="following-title" className="font-display text-xl">{t("Les proches que je suis")}</h2>
        <p className="mt-1 text-sm text-muted">{t("Les personnes qui t'ont ajouté à leurs proches.")}</p>
        {following.length === 0 ? (
          <p className="mt-4 text-sm text-muted">{t("Personne ne partage encore ses Moments avec toi.")}</p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {following.map((p) => (
              <PersonRow key={p.id} p={p} action={
                <button type="button" className="btn-ghost !min-h-9 text-sm" onClick={() => remove(p.username, "following")} disabled={busy === p.username}>
                  {t("Ne plus suivre")}
                </button>
              } />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
