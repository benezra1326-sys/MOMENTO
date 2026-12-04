"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

type Account = { id: string; username: string; name: string; email: string | null; role: string; disabled: boolean; lastLoginAt: string | null; createdAt: string };
type Role = { key: string; label: string; help: string };

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error?.message ?? "Action impossible.");
  return data?.data ?? data;
}

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "jamais");

export function TeamBoard({ me, roles, accounts }: { me: string; roles: Role[]; accounts: Account[] }) {
  const router = useRouter();
  const [form, setForm] = useState({ username: "", name: "", email: "", role: "moderator" });
  const [secret, setSecret] = useState<{ username: string; password: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const label = (k: string) => roles.find((r) => r.key === k)?.label ?? k;

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      const r = (await fn()) as { username?: string; password?: string } | null;
      if (r?.password && r.username) setSecret({ username: r.username, password: r.password });
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };

  return (
    <div className="space-y-4">
      {secret && (
        <div className="rounded-3xl border border-accent/40 bg-accent/10 p-4 sm:p-5" role="status">
          <h2 className="font-display text-lg font-bold">Accès prêt pour {secret.username}</h2>
          <p className="mb-3 text-sm text-ink-2">Transmets-lui ces informations maintenant : le mot de passe ne sera plus affiché. Elle ou il pourra le changer dans « Mon compte ».</p>
          <div className="grid gap-1 rounded-2xl bg-surface p-3 font-mono text-sm">
            <span>Adresse : https://admin.upclose.world</span>
            <span>Identifiant : {secret.username}</span>
            <span>Mot de passe : {secret.password}</span>
          </div>
          <div className="mt-3 flex gap-2">
            <button className="btn-primary" onClick={() => navigator.clipboard?.writeText(`https://admin.upclose.world\nIdentifiant : ${secret.username}\nMot de passe : ${secret.password}`)}>Copier</button>
            <button className="btn-secondary" onClick={() => setSecret(null)}>J&apos;ai noté, masquer</button>
          </div>
        </div>
      )}
      {error && <p className="field-error" role="alert">{error}</p>}

      <section className="rounded-3xl bg-surface p-4 sm:p-5">
        <h2 className="mb-3 font-display text-lg font-bold">Accès ({accounts.length})</h2>
        <div className="divide-y divide-border">
          {accounts.map((a) => (
            <div key={a.id} className={`flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-sm ${a.disabled ? "opacity-60" : ""}`}>
              <div className="min-w-[180px] flex-1">
                <b>{a.name}</b> <span className="font-mono text-muted">{a.username}</span>
                {a.id === me && <span className="ml-2 text-xs text-muted">(toi)</span>}
                {a.disabled && <span className="ml-2 rounded-full bg-danger-soft px-2 text-xs text-danger">désactivé</span>}
                <span className="block text-[13px] text-muted">{a.email ?? "pas d'e-mail"} · dernière connexion : {when(a.lastLoginAt)}</span>
              </div>
              <select aria-label={`Rôle de ${a.username}`} className="input w-auto py-1.5" value={a.role} disabled={busy} onChange={(e) => run(() => post(`/api/bo/equipe/${a.id}`, { action: "role", role: e.target.value }))}>
                {roles.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
              </select>
              {a.id !== me && (
                <div className="flex gap-2">
                  <button className="btn-secondary py-1.5" disabled={busy} onClick={() => { const email = prompt(`E-mail de ${a.username} (pour « Mot de passe oublié ») :`, a.email ?? ""); if (email !== null) run(() => post(`/api/bo/equipe/${a.id}`, { action: "email", email })); }}>E-mail</button>
                  <button className="btn-secondary py-1.5" disabled={busy} onClick={() => confirm(`Créer un nouveau mot de passe pour ${a.username} ? L'ancien ne marchera plus.`) && run(() => post(`/api/bo/equipe/${a.id}`, { action: "reset" }))}>Nouveau mot de passe</button>
                  {a.disabled ? (
                    <button className="btn-secondary py-1.5" disabled={busy} onClick={() => run(() => post(`/api/bo/equipe/${a.id}`, { action: "enable" }))}>Réactiver</button>
                  ) : (
                    <button className="btn-secondary py-1.5 text-danger" disabled={busy} onClick={() => confirm(`Désactiver l'accès de ${a.username} ? Elle ou il est déconnecté tout de suite.`) && run(() => post(`/api/bo/equipe/${a.id}`, { action: "disable" }))}>Désactiver</button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-3xl bg-surface p-4 sm:p-5">
        <h2 className="font-display text-lg font-bold">Créer un accès</h2>
        <p className="mb-3 text-[13px] text-muted">Un mot de passe solide est créé automatiquement et affiché une seule fois.</p>
        <form
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const r = await post("/api/bo/equipe", form);
              setForm({ username: "", name: "", email: "", role: form.role });
              return r;
            });
          }}
        >
          <div>
            <label htmlFor="t-name" className="field-label">Nom</label>
            <input id="t-name" className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Léa Martin" />
          </div>
          <div>
            <label htmlFor="t-user" className="field-label">Identifiant</label>
            <input id="t-user" className="input" autoCapitalize="none" spellCheck={false} value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase() })} placeholder="lea" />
          </div>
          <div>
            <label htmlFor="t-email" className="field-label">E-mail (facultatif)</label>
            <input id="t-email" type="email" className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="lea@exemple.fr" />
          </div>
          <div>
            <label htmlFor="t-role" className="field-label">Rôle</label>
            <select id="t-role" className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              {roles.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
            </select>
          </div>
          <p className="text-[13px] text-muted sm:col-span-2 lg:col-span-4">{label(form.role)} : {roles.find((r) => r.key === form.role)?.help}</p>
          <button className="btn-primary sm:col-span-2 lg:col-span-4 sm:w-fit" disabled={busy || form.username.length < 3 || !form.name.trim()}>{busy ? "Création…" : "Créer l'accès"}</button>
        </form>
      </section>
    </div>
  );
}
