"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import type { MyPeople } from "@/server/follows";
import { Avatar } from "./Avatar";
import { FollowButton } from "./Follow";
import { useT } from "./I18nProvider";

/** « Mes gens » : les personnes suivies, et des petits groupes (Padel, Soirées…) pour créer un Moment rien que pour eux. */
export function MyPeopleManager({ initial }: { initial: MyPeople }) {
  const t = useT();
  const router = useRouter();
  const [editing, setEditing] = useState<{ id: string | null; name: string; members: Set<string> } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { people, groups } = initial;

  if (people.length === 0) {
    return (
      <div className="card p-6 text-center">
        <p className="font-semibold">{t("Tu ne suis encore personne.")}</p>
        <p className="mt-1 text-sm text-muted">{t("Après un Moment, quand tu le notes, tu peux suivre les gens que tu veux revoir. Leurs Moments passent alors en tête de ton fil.")}</p>
      </div>
    );
  }

  const openGroup = (id: string | null) => {
    setError(null);
    const g = groups.find((x) => x.id === id);
    const members = new Set(people.filter((p) => id && p.groupIds.includes(id)).map((p) => p.person.username));
    setEditing({ id, name: g?.name ?? "", members });
  };

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    setError(null);
    const body = { name: editing.name, usernames: [...editing.members] };
    const res = editing.id ? await api(`/api/follows/groups/${editing.id}`, { method: "PATCH", body }) : await api("/api/follows/groups", { body });
    setBusy(false);
    if (!res.ok) return setError(res.error.message);
    setEditing(null);
    router.refresh();
  };

  const remove = async () => {
    if (!editing?.id) return;
    setBusy(true);
    const res = await api(`/api/follows/groups/${editing.id}`, { method: "DELETE" });
    setBusy(false);
    if (!res.ok) return setError(res.error.message);
    setEditing(null);
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <section className="card p-5" aria-labelledby="groupes-title">
        <h2 id="groupes-title" className="font-display text-xl">{t("Mes groupes")}</h2>
        <p className="mt-1 text-sm text-muted">{t("À la création, tu peux montrer un Moment à un groupe d'abord, ou seulement à lui.")}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {groups.map((g) => (
            <button key={g.id} type="button" onClick={() => openGroup(g.id)} className="min-h-9 rounded-full border border-border px-3 text-sm font-semibold hover:border-ink/40">
              {g.name} · {g.count}
            </button>
          ))}
          <button type="button" onClick={() => openGroup(null)} className="min-h-9 rounded-full border border-dashed border-border px-3 text-sm font-semibold text-muted hover:border-ink/40">
            {t("Nouveau groupe")}
          </button>
        </div>
        {editing && (
          <div className="mt-4 space-y-3 border-t border-border pt-4">
            <label className="block">
              <span className="field-label">{t("Nom du groupe")}</span>
              <input className="input" maxLength={30} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder={t("Padel, Soirées…")} />
            </label>
            <ul className="divide-y divide-border">
              {people.map(({ person }) => {
                const on = editing.members.has(person.username);
                return (
                  <li key={person.id}>
                    <label className="flex cursor-pointer items-center gap-3 py-2">
                      <input
                        type="checkbox"
                        className="h-5 w-5 accent-[var(--color-accent)]"
                        checked={on}
                        onChange={() => {
                          const m = new Set(editing.members);
                          if (on) m.delete(person.username);
                          else m.add(person.username);
                          setEditing({ ...editing, members: m });
                        }}
                      />
                      <Avatar person={person} size="sm" />
                      <span className="min-w-0 flex-1 truncate font-semibold">{person.name.split(" ")[0]}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-primary" disabled={busy} onClick={save}>{t("Enregistrer")}</button>
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => setEditing(null)}>{t("Annuler")}</button>
              {editing.id && <button type="button" className="btn-secondary ml-auto text-danger" disabled={busy} onClick={remove}>{t("Supprimer le groupe")}</button>}
            </div>
          </div>
        )}
      </section>

      <section aria-labelledby="suivis-title">
        <h2 id="suivis-title" className="font-display text-xl">{t("Les gens que tu suis")} <span className="text-muted">· {people.length}</span></h2>
        <p className="mt-1 text-sm text-muted">{t("C'est discret : personne ne sait que tu le suis.")}</p>
        <ul className="mt-2 divide-y divide-border">
          {people.map(({ person, groupIds }) => (
            <li key={person.id} className="flex items-center gap-3 py-3">
              <a href={`/u/${person.username}`} className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar person={person} size="sm" />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{person.name.split(" ")[0]}</span>
                  {groupIds.length > 0 && <span className="block truncate text-xs text-muted">{groups.filter((g) => groupIds.includes(g.id)).map((g) => g.name).join(" · ")}</span>}
                </span>
              </a>
              <FollowButton username={person.username} initial small />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
