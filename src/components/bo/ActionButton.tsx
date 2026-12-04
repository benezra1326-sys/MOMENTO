"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

/**
 * Bouton d'action du back-office. Avec `ask`, une petite zone demande la raison avant d'envoyer
 * (elle est écrite dans le journal). Rafraîchit la page une fois l'action faite.
 */
export function ActionButton({ url, body, label, tone = "secondary", ask, confirm, done = "Fait" }: { url: string; body: Record<string, unknown>; label: string; tone?: "primary" | "secondary" | "danger"; ask?: string; confirm?: string; done?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  const cls = tone === "primary" ? "btn-primary" : tone === "danger" ? "btn-danger" : "btn-secondary";
  async function send() {
    setState("busy");
    setError(null);
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, ...(ask ? { reason } : {}) }) });
    if (res.ok) {
      setState("done");
      setOpen(false);
      router.refresh();
      return;
    }
    const data = await res.json().catch(() => null);
    setError(data?.error?.details ? Object.values(data.error.details).join(" ") || data.error.message : (data?.error?.message ?? "Échec."));
    setState("idle");
  }
  if (state === "done") return <span className="text-sm font-semibold text-success">✓ {done}</span>;
  if (open) {
    return (
      <div className="w-full rounded-2xl bg-surface-2 p-3 sm:w-80">
        {ask && (
          <>
            <label className="mb-1 block text-[13px] font-semibold">{ask}</label>
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} className="input min-h-0 py-2 text-base" autoFocus />
          </>
        )}
        {confirm && <p className="text-sm text-ink-2">{confirm}</p>}
        {error && <p className="field-error">{error}</p>}
        <div className="mt-2 flex gap-2">
          <button type="button" onClick={send} disabled={state === "busy"} className={`${cls} min-h-9 px-3 text-sm`}>{state === "busy" ? "…" : "Confirmer"}</button>
          <button type="button" onClick={() => setOpen(false)} className="btn-ghost min-h-9 px-3 text-sm">Annuler</button>
        </div>
      </div>
    );
  }
  return (
    <>
      <button type="button" onClick={() => (ask || confirm ? setOpen(true) : send())} disabled={state === "busy"} className={`${cls} min-h-9 px-3 text-sm`}>{label}</button>
      {error && <span className="field-error">{error}</span>}
    </>
  );
}
