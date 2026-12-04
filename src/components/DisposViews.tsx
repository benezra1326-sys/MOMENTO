"use client";

import Link from "next/link";
import { MapPin, Plus } from "lucide-react";
import { categoryLabel } from "@/config/product";
import { categoryEmoji, slotEmoji } from "@/config/fun";
import { availabilityWhen, dayLabel, slotLabel } from "@/lib/availability-labels";
import { formatKm } from "@/lib/geo";
import type { AvailabilityDTO } from "@/server/availability";
import { Avatar } from "./Avatar";
import { useLocale, useT } from "./I18nProvider";

/**
 * Les dispos des autres : la dispo d'abord (quand, envie de quoi, où), la personne ensuite.
 * 2026-12-04 : Avishay trouvait que les polaroïds montraient trop les profils (effet appli de rencontre).
 */
export function DisposList({ items }: { items: AvailabilityDTO[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((a, i) => (
        <li key={a.id} className="flex">
          <DispoTicket a={a} tilt={i % 3 === 0 ? "-rotate-[0.6deg]" : i % 3 === 1 ? "rotate-[0.6deg]" : ""} />
        </li>
      ))}
    </ul>
  );
}

/** Le haut du ticket prend la couleur du moment : aujourd'hui corail, demain lilas, plus tard papier. */
function tone(day: string, t: (s: string) => string) {
  if (day === t("Aujourd'hui")) return "bg-coral";
  if (day === t("Demain")) return "bg-lilac";
  return "bg-paper-2";
}

function DispoTicket({ a, tilt }: { a: AvailabilityDTO; tilt: string }) {
  const t = useT();
  const locale = useLocale();
  const first = a.person.name.split(" ")[0];
  const day = dayLabel(a.startsAt, a.timezone, locale, t);
  return (
    <article className={`flex w-full flex-col overflow-hidden rounded-[1.4rem] bg-paper text-night transition-transform hover:rotate-0 ${tilt}`}>
      <div className={`px-4 pb-3 pt-3.5 ${tone(day, t)}`}>
        <p className="flex items-center gap-1.5 text-[13px] font-bold">
          <span aria-hidden className="text-base leading-none">{slotEmoji[a.slot] ?? "🕒"}</span> {day} · {slotLabel(a.slot, t)}
        </p>
        <p className="font-display text-[34px] leading-none tracking-tight">
          {a.startTime}<span className="opacity-50">–</span>{a.endTime}
        </p>
      </div>
      <div className="flex-1 space-y-2.5 px-4 pb-4 pt-3.5">
        {a.categories.length ? (
          <ul className="flex flex-wrap gap-1.5" aria-label={t("Envies")}>
            {a.categories.slice(0, 4).map((c) => (
              <li key={c} className="inline-flex items-center gap-1 rounded-lg bg-paper-2 px-2 py-1 text-[13px] font-bold">
                <span aria-hidden className="text-base leading-none">{categoryEmoji[c] ?? "✨"}</span> {t(categoryLabel(c))}
              </li>
            ))}
          </ul>
        ) : (
          <p className="inline-flex items-center gap-1 rounded-lg bg-paper-2 px-2 py-1 text-[13px] font-bold"><span aria-hidden>✨</span> {t("Ouvert à tout")}</p>
        )}
        <p className="flex items-center gap-1 text-[13.5px] font-semibold text-paper-muted">
          <MapPin size={14} aria-hidden className="shrink-0" />
          <span className="truncate">{[a.area, a.city].filter(Boolean).join(", ")}{typeof a.distanceKm === "number" && ` · ${formatKm(a.distanceKm)}`}</span>
        </p>
        {a.note && <p className="line-clamp-2 font-display text-[16px] leading-snug">« {t(a.note)} »</p>}
      </div>
      <div className="ticket-stub flex items-center gap-2.5 px-4 pb-3.5 pt-3">
        <i className="ticket-notch -left-[9px]" aria-hidden />
        <i className="ticket-notch -right-[9px]" aria-hidden />
        <Link href={`/u/${a.person.username}`} className="flex min-w-0 flex-1 items-center gap-2 text-[13.5px] font-bold">
          <Avatar person={a.person} size="sm" />
          <span className="truncate">{first}</span>
        </Link>
        {!a.isMine && (
          <Link href={`/moments/nouveau?dispo=${a.id}`} aria-label={t("Lui proposer un Moment")} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-primary px-3 text-[13px] font-bold text-cream active:scale-95">
            <Plus size={15} strokeWidth={3} aria-hidden /> {t("Inviter")}
          </Link>
        )}
      </div>
      <span className="sr-only">{availabilityWhen(a, locale, t)}</span>
    </article>
  );
}
