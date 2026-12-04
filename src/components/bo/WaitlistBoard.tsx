"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

type Item = { id: string; name: string; username: string; photoUrl: string | null; gallery: string[]; city: string; instagram: string | null; note: string; sponsorHandle: string; sponsor: { username: string; name: string; trusted: boolean } | null; appliedAt: string; age: number | null; certified: boolean; certificationPending: boolean };

const FILTERS = [
  ["all", "Toutes"],
  ["ready", "Prêtes à accepter"],
  ["sponsor", "Avec un membre qui les connaît"],
  ["missing", "À compléter"],
] as const;

const ready = (i: Item) => i.certified && !!i.instagram;

export function WaitlistBoard({ items }: { items: Item[] }) {
  const router = useRouter();
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [done, setDone] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shown = useMemo(() => items.filter((i) => (filter === "ready" ? ready(i) : filter === "sponsor" ? !!i.sponsor : filter === "missing" ? !ready(i) : true)), [items, filter]);
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  async function decide(ids: string[], approve: boolean) {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/bo/acces", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids, approve }) });
    setBusy(false);
    if (!res.ok) {
      setError("L'action n'a pas abouti. Réessaie.");
      return;
    }
    setDone((d) => ({ ...d, ...Object.fromEntries(ids.map((id) => [id, approve ? "Acceptée" : "Refusée"])) }));
    setSel(new Set());
    router.refresh();
  }

  if (!items.length) return <p className="rounded-2xl bg-surface-2/50 px-4 py-6 text-center text-sm text-muted">Aucune demande en attente.</p>;
  return (
    <>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {FILTERS.map(([id, label]) => (
          <button key={id} type="button" onClick={() => setFilter(id)} className={`chip ${filter === id ? "chip-active" : ""}`}>{label} ({items.filter((i) => (id === "ready" ? ready(i) : id === "sponsor" ? !!i.sponsor : id === "missing" ? !ready(i) : true)).length})</button>
        ))}
      </div>
      <div className="divide-y divide-border rounded-3xl bg-surface px-4">
        {shown.map((i) => (
          <div key={i.id} className="flex flex-wrap items-start gap-3 py-4">
            <input type="checkbox" checked={sel.has(i.id)} onChange={() => toggle(i.id)} aria-label={`Choisir ${i.name}`} className="mt-1 h-5 w-5 accent-[var(--color-primary)]" disabled={!!done[i.id]} />
            <div className="flex shrink-0 gap-1.5">
              {[i.photoUrl, ...i.gallery].filter(Boolean).slice(0, 3).map((src, k) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={k} src={src!} alt="" className="h-20 w-16 rounded-xl object-cover" />
              ))}
            </div>
            <div className="min-w-0 flex-[1_1_240px]">
              <Link href={`/bo/membres/${i.id}`} className="font-bold hover:underline">{i.name}{i.age ? `, ${i.age} ans` : ""}{i.city ? ` · ${i.city}` : ""}</Link>
              <div className="text-[13px] text-muted">@{i.username} · demande {new Date(i.appliedAt).toLocaleDateString("fr-FR")}</div>
              {i.note && <p className="mt-1 text-sm text-ink-2">« {i.note} »</p>}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {i.instagram ? (
                  <a href={`https://instagram.com/${encodeURIComponent(i.instagram)}`} target="_blank" rel="noopener noreferrer" className="rounded-full bg-[linear-gradient(45deg,#f09433,#dc2743_55%,#bc1888)] px-3 py-1 text-xs font-bold text-white">Instagram @{i.instagram} ↗</a>
                ) : (
                  <span className="pill bg-danger-soft text-danger">aucun réseau</span>
                )}
                <span className={`pill ${i.certified ? "bg-success-soft text-success" : "bg-warn-soft text-warn"}`}>{i.certified ? "selfie certifié" : i.certificationPending ? "selfie à vérifier" : "selfie manquant"}</span>
                {i.sponsorHandle && <span className={`pill ${i.sponsor ? (i.sponsor.trusted ? "bg-accent/15 text-accent" : "bg-warn-soft text-warn") : "bg-surface-2 text-muted"}`}>{i.sponsor ? `connaît @${i.sponsor.username}${i.sponsor.trusted ? "" : " (à surveiller)"}` : `@${i.sponsorHandle} introuvable`}</span>}
              </div>
            </div>
            <div className="flex flex-wrap gap-2 sm:ml-auto">
              {done[i.id] ? <span className="text-sm font-semibold text-success">✓ {done[i.id]}</span> : (
                <>
                  <button type="button" disabled={busy} onClick={() => decide([i.id], true)} className="btn-primary min-h-9 px-3 text-sm">Accepter</button>
                  <button type="button" disabled={busy} onClick={() => decide([i.id], false)} className="btn-danger min-h-9 px-3 text-sm">Refuser</button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="sticky bottom-3 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-ink px-4 py-3 text-night">
        <span className="text-sm font-semibold">{sel.size ? `${sel.size} demande${sel.size > 1 ? "s" : ""} choisie${sel.size > 1 ? "s" : ""}` : "Coche plusieurs demandes pour les traiter d'un coup"}</span>
        <div className="flex gap-2">
          <button type="button" onClick={() => setSel(new Set(shown.filter(ready).filter((i) => !done[i.id]).map((i) => i.id)))} className="rounded-xl bg-night/10 px-3 py-1.5 text-sm font-semibold">Choisir les prêtes</button>
          <button type="button" disabled={!sel.size || busy} onClick={() => decide([...sel], true)} className="rounded-xl bg-primary px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50">Accepter</button>
          <button type="button" disabled={!sel.size || busy} onClick={() => decide([...sel], false)} className="rounded-xl bg-night/10 px-3 py-1.5 text-sm font-semibold disabled:opacity-50">Refuser</button>
        </div>
      </div>
      {error && <p className="field-error">{error}</p>}
    </>
  );
}
