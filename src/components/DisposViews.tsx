"use client";

import Image from "next/image";
import Link from "next/link";
import { Plus } from "lucide-react";
import { categoryLabel } from "@/config/product";
import { categoryEmoji, slotEmoji } from "@/config/fun";
import { availabilityWhen, dayLabel } from "@/lib/availability-labels";
import { formatKm } from "@/lib/geo";
import type { AvailabilityDTO } from "@/server/availability";
import { useLocale, useT } from "./I18nProvider";

/** Les dispos des autres en polaroïds (choix d'Avishay, 2026-12-03). */
export function DisposList({ items }: { items: AvailabilityDTO[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
      {items.map((a, i) => (
        <li key={a.id}>
          <Polaroid a={a} tilt={i % 3 === 0 ? "-rotate-1" : i % 3 === 1 ? "rotate-1" : "rotate-0"} />
        </li>
      ))}
    </ul>
  );
}

function Emojis({ cats }: { cats: string[] }) {
  const t = useT();
  if (!cats.length) return <span className="text-xs font-semibold opacity-60">{t("Ouvert à tout")}</span>;
  return (
    <span className="flex gap-0.5 text-lg leading-none" aria-label={cats.map((c) => t(categoryLabel(c))).join(", ")}>
      {cats.slice(0, 4).map((c) => <span key={c} aria-hidden>{categoryEmoji[c] ?? "✨"}</span>)}
    </span>
  );
}

/** A : un polaroid par personne, la photo en grand, l'heure en sticker. */
function Polaroid({ a, tilt }: { a: AvailabilityDTO; tilt: string }) {
  const t = useT();
  const locale = useLocale();
  const first = a.person.name.split(" ")[0];
  return (
    <article className={`rounded-[1.4rem] bg-paper p-2 pb-3 text-night transition-transform hover:rotate-0 ${tilt}`}>
      <Link href={`/u/${a.person.username}`} className="relative block aspect-[4/5] overflow-hidden rounded-2xl bg-paper-2">
        {a.person.photoUrl ? (
          <Image src={a.person.photoUrl} alt="" fill sizes="(max-width: 640px) 50vw, 25vw" className="object-cover" />
        ) : (
          <span className="flex h-full items-center justify-center font-display text-5xl text-paper-muted">{first[0]}</span>
        )}
        <span className="absolute left-2 top-2 -rotate-3 rounded-lg bg-lilac px-2 py-1 text-[12px] font-bold text-night">
          {slotEmoji[a.slot] ?? "🕒"} {dayLabel(a.startsAt, a.timezone, locale, t)}
        </span>
      </Link>
      <div className="px-1.5 pt-2.5">
        <p className="truncate font-display text-[19px] leading-tight">{first}</p>
        <p className="truncate text-[12.5px] font-semibold text-paper-muted">
          {a.startTime}–{a.endTime} · {a.area || a.city}
          {typeof a.distanceKm === "number" && ` · ${formatKm(a.distanceKm)}`}
        </p>
        <div className="mt-2 flex items-center justify-between gap-2">
          <Emojis cats={a.categories} />
          {!a.isMine && (
            <Link href={`/moments/nouveau?dispo=${a.id}`} aria-label={t("Lui proposer un Moment")} className="inline-flex h-9 items-center gap-1 rounded-xl bg-primary px-2.5 text-[13px] font-bold text-cream active:scale-95">
              <Plus size={15} strokeWidth={3} aria-hidden /> {t("Inviter")}
            </Link>
          )}
        </div>
      </div>
      <span className="sr-only">{availabilityWhen(a, locale, t)}</span>
    </article>
  );
}
