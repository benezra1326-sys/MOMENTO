"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { MomentPeople } from "@/server/follows";
import { Avatar } from "./Avatar";
import { useT } from "./I18nProvider";

/** Bouton « Suivre / Suivi(e) » : discret, la personne n'est pas prévenue. */
export function FollowButton({ username, initial, small = false }: { username: string; initial: boolean; small?: boolean }) {
  const t = useT();
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toggle = async () => {
    setBusy(true);
    setError(null);
    const next = !on;
    setOn(next);
    const res = await api("/api/follows", { method: next ? "POST" : "DELETE", body: { username } });
    if (!res.ok) {
      setOn(!next);
      setError(res.error.message);
    }
    setBusy(false);
  };
  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-pressed={on}
        className={`inline-flex transition-transform active:scale-[.97] items-center justify-center rounded-xl border font-semibold ${small ? "min-h-9 px-3 text-sm" : "min-h-10 px-4"} ${on ? "border-ink bg-ink text-bg" : "border-border text-ink hover:border-ink/40"}`}
      >
        {on ? t("Suivi") : t("Suivre")}
      </button>
      {error && <span role="alert" className="mt-1 max-w-[14rem] text-right text-xs text-danger">{error}</span>}
    </span>
  );
}

/** Après la note : « On garde le contact ? » avec les gens présents au Moment. */
export function FollowPeopleOfMoment({ momentId }: { momentId: string }) {
  const t = useT();
  const [people, setPeople] = useState<MomentPeople | null>(null);
  useEffect(() => {
    void api<MomentPeople>(`/api/moments/${momentId}/gens`).then((r) => setPeople(r.ok ? r.data : []));
  }, [momentId]);
  if (!people || people.length === 0) return null;
  return (
    <section className="mt-6 w-full text-left" aria-labelledby="gens-title">
      <h2 id="gens-title" className="font-display text-xl">{t("On garde le contact ?")}</h2>
      <p className="mt-1 text-sm text-muted">{t("Suis les gens que tu veux revoir : leurs Moments passeront en tête de ton feed. C'est discret, personne n'est prévenu.")}</p>
      <ul className="mt-3 divide-y divide-border">
        {people.map(({ person, following }) => (
          <li key={person.id} className="flex items-center gap-3 py-3">
            <Avatar person={person} size="sm" />
            <span className="min-w-0 flex-1 truncate font-semibold">{person.name.split(" ")[0]}</span>
            <FollowButton username={person.username} initial={following} small />
          </li>
        ))}
      </ul>
    </section>
  );
}
