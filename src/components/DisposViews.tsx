"use client";

import Image from "next/image";
import Link from "next/link";
import { Plus } from "lucide-react";
import { categoryLabel } from "@/config/product";
import { categoryEmoji, slotEmoji } from "@/config/fun";
import { availabilityWhen, dayLabel } from "@/lib/availability-labels";
import { formatKm } from "@/lib/geo";
import type { AvailabilityDTO } from "@/server/availability";
import { Avatar } from "./Avatar";
import { AvailabilityCard } from "./Availability";
import { useLocale, useT } from "./I18nProvider";

export type DisposView = "polaroid" | "agenda" | "cartes";

/** Les dispos des autres, sous trois présentations possibles (au choix d'Avishay). */
export function DisposList({ items, view }: { items: AvailabilityDTO[]; view: DisposView }) {
  if (view === "agenda") return <Agenda items={items} />;
  if (view === "cartes") {
    return (
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((a) => (
          <li key={a.id} className="flex min-w-0">
            <div className="min-w-0 flex-1 [&>article]:h-full">
              <AvailabilityCard a={a} />
            </div>
          </li>
        ))}
      </ul>
    );
  }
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

/** B : un agenda par jour, une ligne par personne, comme une liste d'invités. */
function Agenda({ items }: { items: AvailabilityDTO[] }) {
  const t = useT();
  const locale = useLocale();
  const groups = new Map<string, AvailabilityDTO[]>();
  for (const a of items) {
    const k = dayLabel(a.startsAt, a.timezone, locale, t);
    groups.set(k, [...(groups.get(k) ?? []), a]);
  }
  const tones = ["bg-coral", "bg-primary text-cream", "bg-paper", "bg-lilac"];
  return (
    <div className="space-y-6">
      {[...groups.entries()].map(([day, list], gi) => (
        <section key={day}>
          <h3 className={`mb-3 inline-block -rotate-2 rounded-xl px-3 py-1 font-display text-xl text-night ${tones[gi % tones.length]}`}>{day}</h3>
          <ul className="divide-y divide-border overflow-hidden rounded-[1.4rem] bg-surface">
            {list.map((a) => (
              <li key={a.id} className="flex items-center gap-3 p-3">
                <Link href={`/u/${a.person.username}`} className="shrink-0"><Avatar person={a.person} size="lg" /></Link>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{a.person.name.split(" ")[0]} <span className="font-semibold text-muted">· {a.area || a.city}</span></p>
                  <p className="text-sm font-semibold text-lilac">{slotEmoji[a.slot] ?? "🕒"} {a.startTime}–{a.endTime}</p>
                  {a.note && <p className="truncate text-[13px] text-ink-2">« {t(a.note)} »</p>}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <Emojis cats={a.categories} />
                  {!a.isMine && (
                    <Link href={`/moments/nouveau?dispo=${a.id}`} className="inline-flex h-8 items-center gap-1 rounded-xl bg-primary px-2.5 text-[12.5px] font-bold text-cream active:scale-95">
                      <Plus size={14} strokeWidth={3} aria-hidden /> {t("Inviter")}
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
