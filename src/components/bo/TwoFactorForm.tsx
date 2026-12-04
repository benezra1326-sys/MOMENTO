"use client";
import { useState } from "react";

export function TwoFactorForm() {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const res = await fetch("/api/bo/2fa", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) });
        if (res.ok) {
          window.location.href = "/bo";
          return;
        }
        const data = await res.json().catch(() => null);
        setError(data?.error?.message ?? "Code incorrect.");
        setBusy(false);
      }}
    >
      <label htmlFor="code" className="field-label">Code à 6 chiffres</label>
      <input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ""))} className="input text-center font-mono text-2xl tracking-[0.3em]" autoFocus />
      {error && <p className="field-error" role="alert">{error}</p>}
      <button className="btn-primary mt-4 w-full" disabled={busy || code.replace(/\s/g, "").length !== 6}>{busy ? "Vérification…" : "Entrer"}</button>
    </form>
  );
}
