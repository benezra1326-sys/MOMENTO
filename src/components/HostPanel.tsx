"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useState } from "react";
import { Ban, BadgeCheck, CheckCheck, Copy, Loader2, Pencil, Rocket, Send, Star, UserPlus } from "lucide-react";
import type { MemberRow, MomentDetailDTO } from "@/server/types";
import { api } from "@/lib/client";
import { formatRelative, utcToZonedLocal } from "@/lib/time";
import { Avatar } from "./Avatar";
import { useLocale, useT } from "./I18nProvider";

/** Lien « Dupliquer » : mêmes infos, une semaine plus tard au même horaire (modifiable avant publication). */
function duplicateHref(m: MomentDetailDTO) {
  const next = utcToZonedLocal(new Date(new Date(m.startsAt).getTime() + 7 * 86400_000), m.timezone);
  const q = new URLSearchParams({
    titre: m.title,
    description: m.description ?? "",
    cat: m.category,
    ville: m.city,
    quartier: m.area ?? "",
    date: next.slice(0, 10),
    heure: next.slice(11, 16),
    places: String(m.capacity),
  });
  return `/moments/nouveau?${q.toString()}`;
}

const statusText: Record<string, string> = {
  ACCEPTED: "Confirmé",
  PENDING: "En attente",
  DECLINED: "Décliné",
  CANCELLED: "Retiré",
};

export function HostPanel({ moment }: { moment: MomentDetailDTO }) {
  const router = useRouter();
  const t = useT();
  const locale = useLocale();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [invitee, setInvitee] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<{ username: string; name: string; photoUrl: string | null; city: string }[]>([]);
  const inviteQuery = invitee.trim().replace(/^@/, "");
  useEffect(() => {
    if (inviteQuery.length < 1) return;
    let live = true;
    const timer = setTimeout(async () => {
      const res = await api<typeof suggestions>(`/api/users/search?q=${encodeURIComponent(inviteQuery)}`);
      if (live && res.ok) setSuggestions(res.data.filter((p) => !(moment.members ?? []).some((m) => m.user.username === p.username && (m.status === "ACCEPTED" || m.status === "PENDING"))));
    }, 200);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [inviteQuery, moment.members]);
  const shownSuggestions = inviteQuery.length > 0 && !suggestions.some((p) => p.username === inviteQuery.toLowerCase()) ? suggestions : [];
  const [showCancel, setShowCancel] = useState(false);
  const [reason, setReason] = useState("");
  const [overrides, setOverrides] = useState<Record<string, MemberRow["status"]>>({});
  const members = (moment.members ?? []).map((m) => (overrides[m.id] ? { ...m, status: overrides[m.id] } : m));
  const acceptedNow = members.filter((m) => m.status === "ACCEPTED").length;
  const spotsLeft = Math.max(0, moment.capacity - acceptedNow);
  const requests = members.filter((m) => m.kind === "REQUEST" && m.status === "PENDING");
  const confirmed = members.filter((m) => m.status === "ACCEPTED");
  const invited = members.filter((m) => m.kind === "INVITE" && m.status === "PENDING");
  const others = members.filter((m) => m.status === "DECLINED" || m.status === "CANCELLED");
  const open = moment.phase === "upcoming" || moment.phase === "ongoing";

  async function run(key: string, url: string, body: unknown = {}, okMsg?: string, apply?: () => void) {
    setBusy(key);
    setError(null);
    setNotice(null);
    const res = await api(url, { body });
    setBusy(null);
    if (!res.ok) {
      setError(res.error.message);
      return false;
    }
    if (okMsg) setNotice(okMsg);
    apply?.();
    startTransition(() => router.refresh());
    return true;
  }

  const row = (m: MemberRow, actions?: React.ReactNode) => (
    <li key={m.id} className="flex flex-wrap items-center gap-3 py-3 sm:flex-nowrap">
      <Link href={`/u/${m.user.username}`}><Avatar person={m.user} size="md" /></Link>
      <div className="min-w-0 flex-1">
        <Link href={`/u/${m.user.username}`} className="block truncate font-semibold hover:underline">{m.user.name}</Link>
        <RequesterMeta person={m.user} info={m.info} />
        {m.message ? <RequestMessage text={t(m.message)} /> : <p className="text-xs text-muted">{m.kind === "INVITE" ? t("Invité(e)", { _g: m.user.grammar }) : t("Demande")} {formatRelative(m.createdAt, locale)}</p>}
      </div>
      {actions ? <div className="flex w-full justify-end pl-14 sm:w-auto sm:pl-0">{actions}</div> : <span className="pill bg-lilac/10 text-ink-2">{t(statusText[m.status])}</span>}
    </li>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {moment.phase === "draft" && (
          <button type="button" className="btn-primary" disabled={!!busy} onClick={() => run("publish", `/api/moments/${moment.id}/publish`, {}, t("Moment publié."))}>
            {busy === "publish" && <Loader2 size={16} className="animate-spin" />} {t("Publier")}
          </button>
        )}
        {moment.phase === "upcoming" && moment.status === "PUBLISHED" && (
          moment.boostedUntil ? (
            <span className="pill bg-accent/15 text-ink"><Rocket size={14} /> {t("Boosté jusqu'à {time}", { time: new Date(moment.boostedUntil).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", weekday: "short" }) })}</span>
          ) : (
            <button
              type="button"
              className="btn-secondary"
              disabled={!!busy}
              onClick={async () => {
                setBusy("boost");
                setError(null);
                const res = await api(`/api/moments/${moment.id}/boost`, { body: {} });
                setBusy(null);
                if (!res.ok) {
                  if (res.error.code === "PREMIUM_REQUIRED") router.push(`/premium?retour=${encodeURIComponent(`/moments/${moment.id}`)}`);
                  else setError(res.error.message);
                  return;
                }
                setNotice(t("Ton Moment est mis en avant dans le feed pendant 24 h."));
                startTransition(() => router.refresh());
              }}
            >
              {busy === "boost" ? <Loader2 size={16} className="animate-spin" /> : <Rocket size={16} />} {t("Booster")}
            </button>
          )
        )}
        {(open || moment.phase === "draft") && (
          <Link href={`/moments/${moment.id}/modifier`} className="btn-secondary"><Pencil size={16} /> {t("Modifier")}</Link>
        )}
        {moment.phase !== "draft" && (
          <Link href={duplicateHref(moment)} className="btn-secondary"><Copy size={16} /> {t("Dupliquer")}</Link>
        )}
        {open && (
          <button type="button" className="btn-danger" onClick={() => setShowCancel((v) => !v)} aria-expanded={showCancel}>
            <Ban size={16} /> {t("Annuler le Moment")}
          </button>
        )}
      </div>

      {showCancel && (
        <form
          className="space-y-3 rounded-2xl border border-danger/20 bg-danger-soft/50 p-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run("cancel", `/api/moments/${moment.id}/cancel`, { reason: reason || null })) setShowCancel(false);
          }}
        >
          <p className="text-sm">
            {t(confirmed.length > 1 ? "Les {n} participants et les demandes en attente seront prévenus. Cette action est définitive." : "Les {n} participant et les demandes en attente seront prévenus. Cette action est définitive.", { n: confirmed.length })}
          </p>
          <label htmlFor="cancel-reason" className="field-label">{t("Motif (facultatif, visible par les participants)")}</label>
          <input id="cancel-reason" className="input" maxLength={280} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("Ex. : météo, imprévu…")} />
          <div className="flex gap-2">
            <button type="button" className="btn-ghost" onClick={() => setShowCancel(false)}>{t("Garder le Moment")}</button>
            <button type="submit" className="btn bg-danger text-night hover:bg-danger/90 inline-flex min-h-11 items-center gap-2 rounded-full px-5 font-semibold" disabled={!!busy}>
              {busy === "cancel" && <Loader2 size={16} className="animate-spin" />} {t("Confirmer l'annulation")}
            </button>
          </div>
        </form>
      )}

      {notice && <p role="status" className="rounded-2xl bg-success-soft px-4 py-2.5 text-sm text-success">{notice}</p>}
      {error && <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-2.5 text-sm text-danger">{error}</p>}

      <section aria-labelledby="req-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="req-title" className="font-semibold">{t("Demandes à traiter")} <span className="text-muted">({requests.length})</span></h3>
          {requests.length > 1 && spotsLeft > 0 && open && (
            <button
              type="button"
              className="btn-secondary !min-h-9 !px-3 text-sm"
              disabled={!!busy}
              onClick={async () => {
                setBusy("all");
                setError(null);
                setNotice(null);
                const res = await api<{ accepted: number; stillPending: number }>(`/api/moments/${moment.id}/join-requests/accept-all`, { body: {} });
                setBusy(null);
                if (!res.ok) return setError(res.error.message);
                const acceptedText = res.data.accepted === 1 ? t("1 personne acceptée.") : t("{n} personnes acceptées.", { n: res.data.accepted });
                const waitingText =
                  res.data.stillPending === 0 ? "" : res.data.stillPending === 1 ? t("1 reste en liste d'attente.") : t("{m} restent en liste d'attente.", { m: res.data.stillPending });
                setNotice(waitingText ? `${acceptedText} ${waitingText}` : acceptedText);
                startTransition(() => router.refresh());
              }}
            >
              {busy === "all" ? <Loader2 size={14} className="animate-spin" /> : <CheckCheck size={15} />}
              {requests.length > spotsLeft ? (spotsLeft === 1 ? t("Accepter la première demande") : t("Accepter les {n} premières demandes", { n: spotsLeft })) : t("Tout accepter")}
            </button>
          )}
        </div>
        {requests.length === 0 ? (
          <p className="mt-1 text-sm text-muted">{t("Aucune demande en attente.")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {requests.map((m) =>
              row(
                m,
                <div className="flex shrink-0 gap-1.5">
                  <button type="button" className="btn-secondary !min-h-9 !px-3 text-sm" disabled={!!busy} onClick={() => run(`d-${m.id}`, `/api/requests/${m.id}/decline`, {}, undefined, () => setOverrides((o) => ({ ...o, [m.id]: "DECLINED" })))} aria-label={t("Refuser la demande de {name}", { name: m.user.name })}>
                    {busy === `d-${m.id}` ? <Loader2 size={14} className="animate-spin" /> : t("Refuser")}
                  </button>
                  <button type="button" className="btn-primary !min-h-9 !px-3 text-sm" disabled={!!busy || spotsLeft === 0} onClick={() => run(`a-${m.id}`, `/api/requests/${m.id}/accept`, {}, undefined, () => setOverrides((o) => ({ ...o, [m.id]: "ACCEPTED" })))} aria-label={t("Accepter la demande de {name}", { name: m.user.name })}>
                    {busy === `a-${m.id}` ? <Loader2 size={14} className="animate-spin" /> : t("Accepter")}
                  </button>
                </div>,
              ),
            )}
          </ul>
        )}
        {requests.length > 0 && spotsLeft === 0 && <p className="mt-2 text-sm text-warn">{t("Le Moment est complet : ces demandes restent en liste d'attente. Si une place se libère, tu pourras les accepter, ou augmente la capacité.")}</p>}
      </section>

      {open && (
        <section aria-labelledby="inv-title">
          <h3 id="inv-title" className="font-semibold">{t("Inviter quelqu'un")}</h3>
          <form
            className="mt-2 flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await run("invite", `/api/moments/${moment.id}/invitations`, { username: invitee }, t("Invitation envoyée à @{u}.", { u: invitee.replace(/^@/, "") }))) setInvitee("");
            }}
          >
            <label htmlFor="invitee" className="sr-only">{t("Pseudo de la personne à inviter")}</label>
            <div className="relative flex-1">
              <UserPlus size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
              <input id="invitee" className="input !pl-10" placeholder={t("Nom ou @pseudo")} value={invitee} onChange={(e) => setInvitee(e.target.value)} autoComplete="off" autoCapitalize="none" role="combobox" aria-expanded={shownSuggestions.length > 0} aria-controls="invitee-list" />
              {shownSuggestions.length > 0 && (
                <ul id="invitee-list" role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-2xl border border-border bg-surface shadow-lg">
                  {shownSuggestions.map((p) => (
                    <li key={p.username} role="option" aria-selected={false}>
                      <button type="button" className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-2/60" onClick={() => setInvitee(p.username)}>
                        <Avatar person={p} size="sm" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{p.name}</span>
                          <span className="block truncate text-xs text-muted">@{p.username}{p.city ? ` · ${p.city}` : ""}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <button type="submit" className="btn-primary" disabled={!invitee.trim() || !!busy}>
              {busy === "invite" ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              <span className="hidden sm:inline">{t("Inviter")}</span>
            </button>
          </form>
          <p className="field-help">{t("Ou partage le lien du Moment : les personnes demanderont à le rejoindre.")}</p>
        </section>
      )}

      {invited.length > 0 && (
        <section>
          <h3 className="font-semibold">{t("Invitations en attente")}</h3>
          <ul className="divide-y divide-border">
            {invited.map((m) =>
              row(
                m,
                <button type="button" className="btn-ghost !min-h-9 !px-3 text-sm text-muted" disabled={!!busy} onClick={() => run(`w-${m.id}`, `/api/requests/${m.id}/cancel`, {}, undefined, () => setOverrides((o) => ({ ...o, [m.id]: "CANCELLED" })))}>
                  {t("Retirer")}
                </button>,
              ),
            )}
          </ul>
        </section>
      )}

      <section>
        <h3 className="font-semibold">{t("Participants confirmés")} <span className="text-muted">({confirmed.length}/{moment.capacity})</span></h3>
        {confirmed.length === 0 ? <p className="mt-1 text-sm text-muted">{t("Personne pour l'instant.")}</p> : <ul className="divide-y divide-border">{confirmed.map((m) => row(m))}</ul>}
      </section>

      {others.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm font-medium text-muted">{t("Historique")} ({others.length})</summary>
          <ul className="divide-y divide-border">{others.map((m) => row(m))}</ul>
        </details>
      )}
    </div>
  );
}

/** Âge, profil vérifié et note : ce dont l'hôte a besoin pour décider en confiance. */
export function RequesterMeta({ person, info }: { person: { verified?: boolean; grammar?: string | null }; info?: MemberRow["info"] }) {
  const t = useT();
  const bits: React.ReactNode[] = [];
  if (info?.age) bits.push(<span key="age">{t("{n} ans", { n: info.age })}</span>);
  if (person.verified) bits.push(<span key="v" className="inline-flex items-center gap-1 text-success"><BadgeCheck size={13} aria-hidden /> {t("Profil vérifié")}</span>);
  if (info) {
    bits.push(
      info.ratingAvg !== null ? (
        <span key="r" className="inline-flex items-center gap-1"><Star size={12} className="fill-current text-accent" aria-hidden /> {info.ratingAvg.toLocaleString("fr-FR")} · {t("{n} avis", { n: info.ratingCount })}</span>
      ) : info.ratingCount > 0 ? (
        <span key="r">{t("{n} avis", { n: info.ratingCount })}</span>
      ) : (
        <span key="r">{t("Nouveau(elle) sur Upclose", { _g: person.grammar })}</span>
      ),
    );
  }
  if (!bits.length) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
      {bits.map((b, i) => (
        <span key={i} className="inline-flex items-center gap-2">{i > 0 && <span aria-hidden>·</span>}{b}</span>
      ))}
    </p>
  );
}

/** Message de la demande en entier, replié s'il est long. */
export function RequestMessage({ text }: { text: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const long = text.length > 120;
  return (
    <p className="text-sm text-ink-2 [overflow-wrap:anywhere]">
      « {long && !open ? `${text.slice(0, 120).trimEnd()}…` : text} »
      {long && (
        <button type="button" className="ml-1 text-xs font-medium text-accent hover:underline" onClick={() => setOpen((v) => !v)}>
          {open ? t("Réduire") : t("Lire tout")}
        </button>
      )}
    </p>
  );
}
