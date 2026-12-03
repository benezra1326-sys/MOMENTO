import Link from "next/link";
import { redirect } from "next/navigation";
import { HeartHandshake, MapPin } from "lucide-react";
import { getViewerSafe } from "@/lib/auth";
import { getLocale, getT, pageTitle } from "@/lib/i18n/server";
import { formatLongDate, formatMomentTime } from "@/lib/time";
import { closeFriendsOverview } from "@/server/proches";
import { Avatar } from "@/components/Avatar";
import { PageTitle } from "@/components/States";
import { ProchesManager } from "@/components/ProchesManager";

export const generateMetadata = pageTitle("Mes proches");
export const dynamic = "force-dynamic";

/** Mes proches : ce que vivent les personnes qui partagent leurs Moments avec moi, et qui voit les miens. */
export default async function ProchesPage() {
  const viewer = await getViewerSafe();
  if (!viewer) redirect("/connexion?suite=/proches");
  const t = await getT();
  const locale = await getLocale();
  const data = await closeFriendsOverview(viewer);
  const now = data.moments.filter((x) => x.moment.ongoing);
  const soon = data.moments.filter((x) => !x.moment.ongoing);
  const card = (x: (typeof data.moments)[number]) => (
    <li key={`${x.friend.id}-${x.moment.id}`}>
      <Link href={`/moments/${x.moment.id}`} className="card flex items-start gap-3 p-4 hover:border-ink/30">
        <Avatar person={x.friend} size="md" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-muted">{x.friend.name.split(" ")[0]}{x.moment.host.id === x.friend.id ? ` · ${t("hôte")}` : ""}</span>
          <span className="block font-semibold">{t(x.moment.title)}</span>
          <span className="block text-sm text-ink-2">
            {x.moment.ongoing
              ? t("En ce moment, jusqu'à {time}", { time: formatMomentTime(x.moment.endsAt, x.moment.timezone, locale) })
              : formatLongDate(x.moment.startsAt, x.moment.timezone, locale)}
          </span>
          <span className="mt-0.5 flex items-center gap-1 text-sm text-muted"><MapPin size={13} aria-hidden /> {[x.moment.placeName, x.moment.area, x.moment.city].filter(Boolean).join(" · ")}</span>
        </span>
      </Link>
    </li>
  );
  return (
    <div className="space-y-8">
      <PageTitle eyebrow={t("Proches")} title={t("Mes proches")} />
      {data.following.length > 0 && (
        <section className="space-y-6" aria-label={t("Les Moments de mes proches")}>
          <div className="space-y-3">
            <h2 className="font-display text-xl">{t("En ce moment")}</h2>
            {now.length ? <ul className="grid gap-3 sm:grid-cols-2">{now.map(card)}</ul> : <p className="text-sm text-muted">{t("Aucun de tes proches n'est dans un Moment en ce moment.")}</p>}
          </div>
          <div className="space-y-3">
            <h2 className="font-display text-xl">{t("Prévu")}</h2>
            {soon.length ? <ul className="grid gap-3 sm:grid-cols-2">{soon.map(card)}</ul> : <p className="text-sm text-muted">{t("Rien de prévu dans les 14 prochains jours.")}</p>}
          </div>
        </section>
      )}
      {data.following.length === 0 && data.mine.length === 0 && (
        <p className="flex items-start gap-3 rounded-2xl bg-surface-2/60 p-4 text-sm text-ink-2">
          <HeartHandshake size={18} className="mt-0.5 shrink-0 text-accent" aria-hidden />
          {t("Ajoute un ou deux proches : ils sauront où tu es quand tu vis un Moment. Et s'ils t'ajoutent aussi, tu verras les leurs ici.")}
        </p>
      )}
      <ProchesManager mine={data.mine} following={data.following} />
    </div>
  );
}
