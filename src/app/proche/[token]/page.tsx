import type { Metadata } from "next";
import Link from "next/link";
import { Clock, HeartHandshake, MapPin, Users } from "lucide-react";
import { getViewerSafe } from "@/lib/auth";
import { getLocale, getT } from "@/lib/i18n/server";
import { formatLongDate, formatMomentTime } from "@/lib/time";
import { getSafetyShare } from "@/server/proches";
import { Avatar } from "@/components/Avatar";
import { FollowProcheButton } from "@/components/ProchesManager";
import { productConfig } from "@/config/product";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  // Lien privé : jamais indexé.
  return { title: t("Un proche partage son Moment"), robots: { index: false, follow: false } };
}

/** Lien « Prévenir un proche » : lisible sans compte, puis invitation à suivre les Moments de la personne. */
export default async function ProchePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const viewer = await getViewerSafe();
  const t = await getT();
  const locale = await getLocale();
  const s = await getSafetyShare(token, viewer);
  if (!s) {
    return (
      <div className="mx-auto mt-10 max-w-md space-y-4 text-center">
        <span className="icon-tile mx-auto h-16 w-16" aria-hidden><HeartHandshake size={32} /></span>
        <h1 className="font-display text-2xl">{t("Ce lien n'est plus actif")}</h1>
        <p className="text-muted">{t("La personne l'a retiré, ou l'heure prévue est passée depuis longtemps.")}</p>
        <Link href="/" className="btn-secondary">{t("Découvrir Upclose")}</Link>
      </div>
    );
  }
  const m = s.moment;
  const first = s.owner.name.split(" ")[0];
  const back = `/proche/${encodeURIComponent(token)}`;
  return (
    <div className="mx-auto max-w-lg space-y-6">
      <header className="space-y-3">
        <p className="eyebrow">{t("Prévenir un proche")}</p>
        <div className="flex items-center gap-3">
          <Avatar person={s.owner} size="lg" />
          <h1 className="font-display text-[clamp(1.6rem,5vw,2.2rem)] leading-tight">
            {t("{name} partage son Moment avec toi", { name: first })}
          </h1>
        </div>
        <p className="text-muted">{t("Pour que tu saches où {name} est, avec qui, et jusqu'à quelle heure.", { name: first })}</p>
      </header>

      <section className="card space-y-4 p-5">
        {m.cancelled && <p className="pill bg-danger-soft text-danger">{t("Ce Moment a été annulé.")}</p>}
        <h2 className="font-display text-2xl">{t(m.title)}</h2>
        <ul className="space-y-3 text-[15px]">
          <li className="flex gap-3">
            <Clock size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden />
            <span>
              {formatLongDate(m.startsAt, m.timezone, locale)} → {formatMomentTime(m.endsAt, m.timezone, locale)}
              <span className="block text-sm text-muted">{t("Lien actif jusqu'à {time}", { time: formatLongDate(s.untilAt, m.timezone, locale) })}</span>
            </span>
          </li>
          <li className="flex gap-3">
            <MapPin size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden />
            <span>
              {[m.placeName, m.area, m.city].filter(Boolean).join(" · ")}
              {m.address && <span className="block font-medium">{m.address}</span>}
              {m.address && (
                <a className="text-sm text-accent underline-offset-2 hover:underline" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${m.address}, ${m.city}`)}`} target="_blank" rel="noopener noreferrer">
                  {t("Ouvrir dans Google Maps")}
                </a>
              )}
            </span>
          </li>
          <li className="flex gap-3">
            <Users size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden />
            <span className="min-w-0 flex-1 space-y-2">
              <span className="flex items-center gap-2"><Avatar person={m.host} size="sm" /> {t("Hôte : {name}", { name: m.host.name })}</span>
              {m.people.length > 0 && (
                <span className="flex flex-wrap gap-2">
                  {m.people.map((p) => (
                    <span key={p.id} className="flex items-center gap-1.5 rounded-full border border-border py-0.5 pl-0.5 pr-2.5 text-sm"><Avatar person={p} size="xs" /> {p.name.split(" ")[0]}</span>
                  ))}
                </span>
              )}
            </span>
          </li>
        </ul>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-display text-xl">{t("Suis les Moments de {name}", { name: first })}</h2>
        {s.isOwner ? (
          <p className="text-sm text-muted">{t("C'est ton lien. Ton proche le voit comme ceci.")}</p>
        ) : s.following ? (
          <p className="text-sm text-muted">
            {t("Tu suis déjà les Moments de {name}.", { name: first })} <Link href="/proches" className="font-semibold text-accent">{t("Mes proches")}</Link>
          </p>
        ) : s.acceptedByOther ? (
          <p className="text-sm text-muted">{t("Demande à {name} de t'ajouter à ses proches depuis Upclose.", { name: first })}</p>
        ) : viewer ? (
          <>
            <p className="text-sm text-muted">{t("Tu verras les Moments que {name} vit et prévoit. {name} peut te retirer à tout moment.", { name: first })}</p>
            <FollowProcheButton token={token} />
          </>
        ) : (
          <>
            <p className="text-sm text-muted">{t("Avec un compte Upclose, tu vois les Moments que {name} vit et prévoit. Et toi aussi, tu peux créer les tiens.", { name: first })}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Link href={`/inscription?suite=${encodeURIComponent(back)}`} className="btn-primary w-full">{t("Demander une invitation")}</Link>
              <Link href={`/connexion?suite=${encodeURIComponent(back)}`} className="btn-secondary w-full">{t("J'ai déjà un compte")}</Link>
            </div>
          </>
        )}
      </section>

      <p className="text-center text-sm text-muted">
        <Link href="/" className="font-display italic">{productConfig.tagline}</Link>
      </p>
    </div>
  );
}
