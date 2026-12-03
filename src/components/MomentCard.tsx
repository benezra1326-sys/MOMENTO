"use client";

import { formatKm } from "@/lib/geo";

import { demoLabelsVisible } from "@/lib/env";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useState } from "react";
import { useLocale, useT } from "./I18nProvider";
import { Check, Clock, Loader2, Mail } from "lucide-react";
import type { MomentCardDTO, ViewerMembership } from "@/server/types";
import { formatMomentTime } from "@/lib/time";
import { api } from "@/lib/client";
import { Avatar, AvatarStack } from "./Avatar";
import { MomentMedia } from "./MomentMedia";
import { membershipLabel, membershipTone, spotsLabel, statusTone } from "./moment-labels";
import { useStamp } from "./Stamp";

const stateClass = {
  ok: "bg-success",
  wait: "bg-warn",
  invite: "bg-coral",
  off: "bg-paper",
};
const stateIcon = { ok: Check, wait: Clock, invite: Mail, off: null };

/** « VEN » et « 4 déc. » dans le fuseau du Moment. */
function dayParts(iso: string, tz: string, locale: string) {
  const d = new Date(iso);
  const loc = locale === "en" ? "en-GB" : "fr-FR";
  const weekday = new Intl.DateTimeFormat(loc, { weekday: "short", timeZone: tz }).format(d).replace(".", "").toUpperCase();
  const day = new Intl.DateTimeFormat(loc, { day: "numeric", month: "short", timeZone: tz }).format(d);
  return { weekday, day };
}

/**
 * Carte de Moment « ticket » : la photo, puis un talon crème avec l'heure en gros, le lieu, les visages
 * et, dans le fil, le bouton « Je viens » (demande envoyée sans quitter le fil).
 */
export function MomentCard({ moment, autoplay = true, priority = false, signedIn }: { moment: MomentCardDTO; autoplay?: boolean; priority?: boolean; signedIn?: boolean }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [stamp, showStamp] = useStamp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [local, setLocal] = useState<ViewerMembership | undefined>(undefined);
  const ms = local !== undefined ? local : moment.viewerMembership;
  const href = `/moments/${moment.id}`;
  const mine = membershipLabel(ms, t);
  const mineTone = membershipTone(ms);
  const StateIcon = mineTone ? stateIcon[mineTone] : null;
  const title = t(moment.title);
  const tone = statusTone(moment);
  // Quartier et ville : « Centro, Marbella » (un quartier seul ne dit pas dans quelle ville c'est).
  const area = t(moment.area);
  const where = area && area.toLowerCase() !== moment.city.toLowerCase() ? `${area}, ${moment.city}` : moment.city;
  const place = moment.placeName ? t(moment.placeName) : where;
  const { weekday, day } = dayParts(moment.startsAt, moment.timezone, locale);

  // Un seul sticker par carte, le plus utile : ton statut, puis 18+, places, « Mis en avant », « Nouveau ».
  const sticker = moment.isHost ? (
    <span className="sticker bg-lilac">{t("Ton Moment")}</span>
  ) : mineTone ? (
    <span className={`sticker ${stateClass[mineTone]}`}>
      {StateIcon && <StateIcon size={13} strokeWidth={3} aria-hidden />} {mine}
    </span>
  ) : moment.phase === "ongoing" ? (
    <span className="sticker bg-success">{t("En cours")}</span>
  ) : moment.isAdult ? (
    <span className="sticker bg-paper">18+</span>
  ) : tone !== "neutral" ? (
    <span className={`sticker ${tone === "hot" ? "bg-coral" : "bg-paper"}`}>{spotsLabel(moment, t)}</span>
  ) : moment.blackOnly ? (
    <span className="sticker bg-paper">Black</span>
  ) : moment.boosted ? (
    <span className="sticker bg-paper">{t("Mis en avant")}</span>
  ) : moment.isNew ? (
    <span className="sticker bg-lilac">{t("Nouveau")}</span>
  ) : null;

  // « Je viens » directement sur la carte : seulement quand une simple demande suffit.
  const canQuickJoin =
    signedIn !== undefined &&
    !moment.isHost &&
    !ms &&
    (moment.phase === "upcoming" || moment.phase === "ongoing") &&
    moment.visibility !== "INVITE_ONLY" &&
    !moment.blackOnly &&
    !(moment.isDemo && demoLabelsVisible);

  async function join() {
    if (!signedIn) return router.push(`/connexion?suite=${encodeURIComponent(href)}`);
    setBusy(true);
    setError(null);
    const res = await api<{ id: string; status: "PENDING" | "ACCEPTED" | "DECLINED" | "CANCELLED" }>(`/api/moments/${moment.id}/join-requests`, { body: { message: null, showOnMoment: true } });
    setBusy(false);
    if (!res.ok) {
      if (res.error.code === "CERTIFICATION_REQUIRED") return router.push(`/moi/certification?retour=${encodeURIComponent(href)}`);
      return setError(res.error.message);
    }
    setLocal({ id: res.data.id, kind: "REQUEST", status: res.data.status === "CANCELLED" ? "PENDING" : res.data.status, initiatedByViewer: true });
    if (res.data.status === "ACCEPTED") showStamp(t("C'est noté !"), t("Ta place est confirmée"));
    else showStamp(t("C'est noté !"), t("L'hôte te répond vite"));
    startTransition(() => router.refresh());
  }

  const going = moment.attendeesPreview.length;
  return (
    <article className="group relative">
      {stamp}
      {sticker && <div className="absolute left-3 top-3 z-10">{sticker}</div>}
      <Link href={href} className="relative block aspect-[4/5] overflow-hidden rounded-t-[1.75rem] bg-night" aria-label={t("Voir le Moment : {title}", { title })}>
        <MomentMedia moment={moment} autoplay={autoplay} priority={priority} className="transition-transform duration-700 group-hover:scale-[1.03]" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/5 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-4 text-white">
          {moment.mediaType !== "TEXT" && <h3 className="font-display text-[1.75rem] leading-[1] drop-shadow-sm">{title}</h3>}
        </div>
      </Link>
      <div className="ticket-stub paper rounded-b-[1.6rem] px-4 pb-4 pt-3.5">
        <i className="ticket-notch -left-[9px]" aria-hidden />
        <i className="ticket-notch -right-[9px]" aria-hidden />
        <div className="flex items-center gap-3">
          <Link href={href} className="flex w-[62px] shrink-0 flex-col items-center rounded-xl bg-night py-1.5 text-cream" tabIndex={-1}>
            <span className="text-[10.5px] font-bold tracking-[0.06em] text-coral">{weekday} {day.split(" ")[0]}</span>
            <span className="font-display text-[1.3rem] leading-none">{formatMomentTime(moment.startsAt, moment.timezone, locale)}</span>
          </Link>
          <div className="min-w-0 flex-1">
            <Link href={href} className="block truncate text-[15px] font-bold leading-tight">
              {place}
            </Link>
            <p className="mt-0.5 truncate text-[13px] text-paper-muted">
              {place !== where ? where : day}
              {typeof moment.distanceKm === "number" && <> · {t("à {d}", { d: formatKm(moment.distanceKm) })}</>}
            </p>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2.5">
          <Link href={`/u/${moment.host.username}`} className="flex min-w-0 flex-1 items-center gap-2">
            <Avatar person={moment.host} size="sm" />
            <span className="min-w-0 text-[13px] leading-tight">
              <span className="block truncate font-bold">{moment.host.name}</span>
              <span className="block truncate text-paper-muted">
                {going > 0 ? ((moment.acceptedCount || going) > 1 ? t("{n} y vont déjà", { n: moment.acceptedCount || going }) : t("1 personne y va déjà")) : t("Sois parmi les premiers")}
                {moment.isDemo && demoLabelsVisible && <> · {t("Exemple")}</>}
              </span>
            </span>
          </Link>
          {going > 0 && <AvatarStack people={moment.attendeesPreview} max={3} size="xs" />}
        </div>
        {canQuickJoin && (
          <button type="button" onClick={join} disabled={busy} className="btn-primary mt-3 w-full">
            {busy && <Loader2 size={16} className="animate-spin" />}
            {moment.spotsLeft === 0 ? t("Me mettre en liste d'attente") : t("Je viens")}
          </button>
        )}
        {error && <p role="alert" className="mt-2 text-center text-[13px] font-semibold text-[#b3243f]">{error}</p>}
      </div>
    </article>
  );
}
