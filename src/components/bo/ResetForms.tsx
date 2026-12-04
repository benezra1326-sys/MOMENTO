"use client";
import Link from "next/link";
import { useState } from "react";
import { PasswordInput } from "./PasswordInput";

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error?.message ?? "Une erreur est survenue.");
  return data?.data;
}

export function ForgotForm() {
  const [login, setLogin] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (done) {
    return (
      <>
        <p className="text-sm text-ink-2" role="status">{done}</p>
        <Link href="/bo/connexion" className="btn-secondary mt-4 w-full">Retour à la connexion</Link>
      </>
    );
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          setDone((await post("/api/bo/mot-de-passe-oublie", { login }))?.message ?? "Lien envoyé.");
        } catch (err) {
          setError((err as Error).message);
        }
        setBusy(false);
      }}
    >
      <p className="mb-4 text-sm text-muted">Indique ton identifiant ou ton e-mail : on t&apos;envoie un lien pour choisir un nouveau mot de passe.</p>
      <label htmlFor="login" className="field-label">Nom d&apos;utilisateur ou e-mail</label>
      <input id="login" autoComplete="username" autoCapitalize="none" spellCheck={false} value={login} onChange={(e) => setLogin(e.target.value)} className="input" autoFocus />
      {error && <p className="field-error" role="alert">{error}</p>}
      <button className="btn-primary mt-4 w-full" disabled={busy || !login.trim()}>{busy ? "Envoi…" : "Recevoir le lien"}</button>
      <Link href="/bo/connexion" className="mt-4 block text-center text-sm text-accent">Retour à la connexion</Link>
    </form>
  );
}

export function ResetForm({ token, min }: { token: string; min: number }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!token) {
    return (
      <>
        <p className="text-sm text-ink-2">Ce lien est incomplet. Demande un nouveau lien.</p>
        <Link href="/bo/mot-de-passe-oublie" className="btn-secondary mt-4 w-full">Mot de passe oublié</Link>
      </>
    );
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          await post("/api/bo/nouveau-mot-de-passe", { token, password });
          window.location.href = "/bo";
          return;
        } catch (err) {
          setError((err as Error).message);
        }
        setBusy(false);
      }}
    >
      <label htmlFor="password" className="field-label">Nouveau mot de passe ({min} caractères minimum)</label>
      <PasswordInput id="password" autoComplete="new-password" minLength={min} value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
      {error && <p className="field-error" role="alert">{error}</p>}
      <button className="btn-primary mt-4 w-full" disabled={busy || password.length < min}>{busy ? "Enregistrement…" : "Enregistrer et entrer"}</button>
    </form>
  );
}

export function EmailForm({ initial }: { initial: string }) {
  const [email, setEmail] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMsg(null);
        try {
          await post("/api/bo/email", { email });
          setMsg({ ok: true, text: "Adresse enregistrée." });
        } catch (err) {
          setMsg({ ok: false, text: (err as Error).message });
        }
        setBusy(false);
      }}
    >
      <label htmlFor="bo-email" className="field-label">E-mail (pour « Mot de passe oublié »)</label>
      <input id="bo-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" />
      {msg && <p className={msg.ok ? "text-sm text-success" : "field-error"} role="alert">{msg.text}</p>}
      <button className="btn-secondary" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer l'adresse"}</button>
    </form>
  );
}
