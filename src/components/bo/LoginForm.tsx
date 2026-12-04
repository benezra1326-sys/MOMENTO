"use client";
import Link from "next/link";
import { useState } from "react";
import { PasswordInput } from "./PasswordInput";

export function LoginForm() {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const res = await fetch("/api/bo/connexion", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ login, password }) });
        if (res.ok) {
          window.location.href = "/bo";
          return;
        }
        const data = await res.json().catch(() => null);
        setError(data?.error?.message ?? "Identifiant ou mot de passe incorrect.");
        setBusy(false);
      }}
    >
      <label htmlFor="login" className="field-label">Nom d&apos;utilisateur ou e-mail</label>
      <input id="login" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} value={login} onChange={(e) => setLogin(e.target.value)} className="input" autoFocus />
      <label htmlFor="password" className="field-label mt-3">Mot de passe</label>
      <PasswordInput id="password" name="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      {error && <p className="field-error" role="alert">{error}</p>}
      <button className="btn-primary mt-4 w-full" disabled={busy || !login.trim() || !password}>{busy ? "Connexion…" : "Se connecter"}</button>
      <Link href="/bo/mot-de-passe-oublie" className="mt-4 block text-center text-sm text-accent">Mot de passe oublié ?</Link>
    </form>
  );
}
