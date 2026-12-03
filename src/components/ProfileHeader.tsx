import Link from "next/link";
import { AtSign, Camera, Clock, MapPin, Star } from "lucide-react";
import type { MomentCardDTO } from "@/server/types";
import { Avatar } from "./Avatar";
import { DemoBadge } from "./DemoBadge";
import { MomentCard } from "./MomentCard";
import { MomentMedia } from "./MomentMedia";
import { getLocale, getT } from "@/lib/i18n/server";
import { intlLocale } from "@/lib/i18n/core";

type Profile = {
  name: string;
  username: string;
  bio: string;
  city: string;
  interests: string[];
  photoUrl: string | null;
  isDemo: boolean;
  tier?: "free" | "plus" | "black";
  memberSince: string;
  hosted: MomentCardDTO[];
  attended: MomentCardDTO[];
  showPastMoments: boolean;
  isSelf: boolean;
  instagram?: string | null;
  gallery?: string[];
  verified?: boolean;
  grammar?: string | null;
  reputation?: {
    avg: number | null; count: number; hostAvg: number | null; hostCount: number; badges: string[];
    qualities?: { id: string; label: string; icon: string; count: number; share: number }[];
    againPct?: number | null;
  } | null;
};

export async function ProfileHeader({ p, pending = false, children }: { p: Profile; pending?: boolean; children?: React.ReactNode }) {
  const t = await getT();
  const since = new Intl.DateTimeFormat(intlLocale(await getLocale()), { month: "long", year: "numeric" }).format(new Date(p.memberSince));
  const lived = p.attended.filter((m) => m.phase === "ended").length + p.hosted.filter((m) => m.phase === "ended").length;
  return (
    <section className="overflow-hidden">
      <div className="pb-2">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <span className="rounded-full border-4 border-paper"><Avatar person={p} size="xl" /></span>
          {children}
        </div>
        <h1 className="font-display mt-3 flex flex-wrap items-center gap-2 text-[2.4rem] leading-none">
          {p.name} {p.isDemo && <DemoBadge />}
          {p.tier === "plus" && <span className="pill bg-accent/15 font-sans text-xs font-semibold text-ink">Upclose+</span>}
          {p.tier === "black" && <span className="pill border border-white/25 bg-night font-sans text-xs font-semibold text-white">Black</span>}
          {p.verified && (
            <span className="pill gap-1.5 bg-white/90 font-sans text-xs font-semibold text-[#1a1530]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/upclose-symbol.svg" alt="" width={13} height={15} /> {t("Photo certifiée")}
            </span>
          )}
        </h1>
        <p className="text-muted">@{p.username}</p>
        {p.bio && <p className="mt-3 max-w-xl text-ink-2">{t(p.bio)}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
          {p.city && <span className="flex items-center gap-1"><MapPin size={14} /> {p.city}</span>}
          <span>{t("Membre depuis {date}", { date: since })}</span>
          {p.reputation && (p.reputation.hostAvg ?? p.reputation.avg) !== null && (
            <Link href={`/u/${p.username}/avis`} className="flex items-center gap-1 text-ink-2 underline-offset-2 hover:underline">
              <Star size={14} className="fill-current text-coral" /> {(p.reputation.hostAvg ?? p.reputation.avg)!.toFixed(1).replace(".", ",")}/5
              <span className="text-muted">· {t("{n} avis", { n: p.reputation.hostAvg !== null ? p.reputation.hostCount : p.reputation.count })}</span>
            </Link>
          )}
        </div>
        {p.isSelf && !p.verified && pending && (
          <Link href="/moi/certification" className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-2/60 px-3 py-1.5 text-sm font-medium text-ink-2 hover:bg-surface-2">
            <Clock size={15} /> {t("Vérification en cours")} <span className="text-xs text-muted">· {t("on te prévient dès que c'est validé")}</span>
          </Link>
        )}
        {p.isSelf && !p.verified && !pending && (
          <Link href="/moi/certification" className="mt-3 inline-flex -rotate-1 items-center gap-1.5 rounded-xl bg-coral px-3 py-2 text-sm font-bold text-night transition-transform hover:rotate-0">
            <Camera size={15} /> {t("Vérifier mon profil")} <span className="text-xs font-semibold text-night/70">· {t("gratuit, moins d'une minute")}</span>
          </Link>
        )}
        {p.reputation?.qualities && p.reputation.qualities.length > 0 && (
          <Link href={`/u/${p.username}/avis`} className="mt-5 block max-w-xl">
            <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <span className="whitespace-nowrap font-display text-lg">{t("Ses points forts")}</span>
              {typeof p.reputation.againPct === "number" && (
                <span className="text-xs text-ink-2">{t("{n} % referaient un Moment ensemble", { n: p.reputation.againPct })}</span>
              )}
            </span>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {p.reputation.qualities.slice(0, 5).map((q) => (
                <span key={q.id} className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-surface px-2.5 py-1 text-sm font-semibold text-ink">
                  {t(q.label, { _g: p.grammar })} <span className="text-xs font-bold text-coral">×{q.count}</span>
                </span>
              ))}
            </div>
          </Link>
        )}
        {p.instagram && (
          <a
            href={`https://instagram.com/${p.instagram}`}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-surface-2/70 px-3 py-1.5 text-sm text-ink-2 hover:text-ink"
          >
            <AtSign size={14} /> instagram.com/{p.instagram} <span className="text-xs text-muted">· {t("non vérifié")}</span>
          </a>
        )}
        {p.reputation && p.reputation.badges.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={t("Badges")}>
            {p.reputation.badges.map((b) => <li key={b} className="pill bg-accent/15 text-ink">{t(b, { _g: p.grammar })}</li>)}
          </ul>
        )}
        {p.interests.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-1.5" aria-label={t("Centres d'intérêt")}>
            {p.interests.map((i) => <li key={i} className="pill bg-surface-2 text-ink">{t(i)}</li>)}
          </ul>
        )}
        {p.gallery && p.gallery.length > 0 && (
          <ul className="mt-5 flex snap-x gap-2 overflow-x-auto pb-1" aria-label={t("Photos")}>
            {p.gallery.map((url) => (
              <li key={url} className="aspect-[4/5] w-28 shrink-0 snap-start overflow-hidden rounded-2xl bg-surface-2 sm:w-36">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" />
              </li>
            ))}
          </ul>
        )}
        {/* Tampons : les Moments vécus d'abord (l'indicateur qui compte dans la Bible). */}
        <dl className="mt-6 flex gap-3 text-night">
          <div className="flex h-[88px] w-[88px] -rotate-[8deg] flex-col-reverse items-center justify-center rounded-full bg-coral text-center"><dt className="text-[11px] font-bold leading-tight">{t("Vécus")}</dt><dd className="font-display text-[28px] leading-none">{lived}</dd></div>
          <div className="flex h-[88px] w-[88px] rotate-[5deg] flex-col-reverse items-center justify-center rounded-full bg-paper text-center"><dt className="text-[11px] font-bold leading-tight">{t("Créés")}</dt><dd className="font-display text-[28px] leading-none">{p.hosted.filter((m) => m.status !== "DRAFT").length}</dd></div>
          <div className="flex h-[88px] w-[88px] -rotate-[3deg] flex-col-reverse items-center justify-center rounded-full bg-lilac text-center"><dt className="text-[11px] font-bold leading-tight">{t("Rejoints")}</dt><dd className="font-display text-[28px] leading-none">{p.attended.length}</dd></div>
        </dl>
      </div>
    </section>
  );
}

export async function ProfileMoments({ p, narrow = false }: { p: Profile; narrow?: boolean }) {
  const t = await getT();
  const loc = intlLocale(await getLocale());
  const grid = narrow ? "grid grid-cols-1 gap-5 sm:grid-cols-2" : "grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3";
  const upcomingHosted = p.hosted.filter((m) => m.phase === "upcoming" || m.phase === "ongoing" || (p.isSelf && m.phase === "draft"));
  const past = [...p.hosted.filter((m) => m.phase === "ended"), ...p.attended.filter((m) => m.phase === "ended")];
  return (
    <div className="space-y-8">
      <section>
        <h2 className="font-display mb-4 text-2xl">{p.isSelf ? t("Mes Moments") : t("Ses prochains Moments")}</h2>
        {upcomingHosted.length === 0 ? (
          <p className="text-muted">{t("Aucun Moment à venir.")}</p>
        ) : (
          <ul className={grid}>{upcomingHosted.map((m) => <li key={m.id}><MomentCard moment={m} autoplay={false} /></li>)}</ul>
        )}
      </section>
      {(p.showPastMoments || p.isSelf) && (
        <section>
          <h2 className="font-display mb-1 text-2xl">{p.isSelf ? t("Mon carnet") : t("Son carnet")}</h2>
          {p.isSelf && !p.showPastMoments && <p className="mb-3 text-sm text-muted">{t("Masqués sur ton profil public (réglage ci-dessous).")}</p>}
          {past.length === 0 ? (
            <p className="mt-3 text-muted">{t("Pas encore de Moment vécu.")}</p>
          ) : (
            // Le carnet : les Moments vécus en polaroïds, un peu de travers.
            <ul className="mt-4 grid grid-cols-2 gap-4 px-1 sm:grid-cols-3 lg:grid-cols-4">
              {past.map((m, i) => (
                <li key={`p-${m.id}`} style={{ transform: `rotate(${[-3, 2.5, 1.5, -2, 3, -1.5][i % 6]}deg)` }}>
                  <Link href={`/moments/${m.id}`} className="paper block rounded-md p-1.5 pb-2.5 shadow-[0_8px_18px_rgb(0_0_0/0.35)] transition-transform hover:-translate-y-1">
                    <span className="relative block aspect-square overflow-hidden rounded-[3px] bg-night">
                      <MomentMedia moment={m} autoplay={false} sizes="(min-width: 1024px) 20vw, 45vw" />
                    </span>
                    <span className="mt-1.5 block truncate px-0.5 text-[13px] font-bold">{t(m.title)}</span>
                    <span className="block px-0.5 text-[11px] text-paper-muted">{new Date(m.startsAt).toLocaleDateString(loc, { month: "short", year: "numeric", timeZone: m.timezone })}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
