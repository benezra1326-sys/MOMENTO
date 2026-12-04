"use client";
import { useState } from "react";
import { PasswordInput } from "./PasswordInput";

export function PasswordForm({ min }: { min: number }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMsg(null);
        const res = await fetch("/api/bo/mot-de-passe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ current, next }) });
        const data = await res.json().catch(() => null);
        if (res.ok) {
          setCurrent("");
          setNext("");
          setMsg({ ok: true, text: "Mot de passe changé. Les autres appareils connectés sont déconnectés." });
        } else setMsg({ ok: false, text: data?.error?.message ?? "Impossible de changer le mot de passe." });
        setBusy(false);
      }}
    >
      <input type="text" name="username" autoComplete="username" hidden readOnly />
      <label htmlFor="bo-current" className="field-label">Mot de passe actuel</label>
      <PasswordInput id="bo-current" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      <label htmlFor="bo-next" className="field-label">Nouveau mot de passe ({min} caractères minimum)</label>
      <PasswordInput id="bo-next" autoComplete="new-password" minLength={min} value={next} onChange={(e) => setNext(e.target.value)} />
      {msg && <p className={msg.ok ? "text-sm text-success" : "field-error"} role="alert">{msg.text}</p>}
      <button className="btn-primary" disabled={busy || !current || next.length < min}>{busy ? "Enregistrement…" : "Changer le mot de passe"}</button>
    </form>
  );
}
