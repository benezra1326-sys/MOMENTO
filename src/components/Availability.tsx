"use client";

import { demoLabelsVisible } from "@/lib/env";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, CalendarHeart, Eye, EyeOff, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { availabilitySlots, categories, categoryLabel, productConfig } from "@/config/product";
import { categoryEmoji, slotEmoji } from "@/config/fun";
import { areaExample } from "@/lib/area-example";
import { api } from "@/lib/client";
import { availabilityWhen, dayLabel } from "@/lib/availability-labels";
import { formatMomentTime } from "@/lib/time";
import { formatKm } from "@/lib/geo";
import type { AvailabilityDTO } from "@/server/availability";
import { Avatar } from "./Avatar";
import { DemoBadge } from "./DemoBadge";
import { useGrammar, useLocale, useT } from "./I18nProvider";
import { useStamp } from "./Stamp";

type Values = { date: string; slot: string; startTime: string; endTime: string; city: string; area: string; categories: string[]; note: string };

const slotTimes = (id: string) => availabilitySlots.find((s) => s.id === id) ?? availabilitySlots[3];

/** Carte d'une disponibilité : la personne, le créneau, ses envies, et l'action « Proposer un Moment ». */
export function AvailabilityCard({ a, compact = false }: { a: AvailabilityDTO; compact?: boolean }) {
  const t = useT();
  const locale = useLocale();
  if (compact) {
    return (
      <article className="card flex w-[16.5rem] shrink-0 snap-start flex-col gap-2.5 p-3.5">
        <Link href={`/u/${a.person.username}`} className="flex min-w-0 items-center gap-2.5 rounded-2xl hover:opacity-90">
          <Avatar person={a.person} size="md" />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-sm font-semibold">
              <span className="truncate">{a.person.name}</span>
              {a.isDemo && <DemoBadge />}
            </span>
            <span className="block truncate text-[13px] font-medium text-accent">{availabilityWhen(a, locale, t)}</span>
          </span>
        </Link>
        <p className="truncate text-xs text-muted">
          {[a.area && a.area.toLowerCase() !== a.city.toLowerCase() ? `${a.area}, ${a.city}` : a.city, ...a.categories.slice(0, 2).map((c) => t(categoryLabel(c)))].join(" · ")}
        </p>
        {!a.isMine && (
          <Link href={`/moments/nouveau?dispo=${a.id}`} className="btn-secondary !min-h-10 w-full text-sm">
            <Plus size={15} /> {t("Proposer un Moment")}
          </Link>
        )}
      </article>
    );
  }
  const where = a.area || a.city;
  const envies = a.categories.slice(0, 2).map((c) => t(categoryLabel(c))).join(", ");
  return (
    <article className="card flex flex-col gap-3 p-4">
      <Link href={`/u/${a.person.username}`} className="flex min-w-0 items-center gap-3 rounded-2xl hover:opacity-90">
        <Avatar person={a.person} size="lg" />
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 font-semibold">
            <span className="truncate">{a.person.name}</span>
            {a.isDemo && demoLabelsVisible && <span className="shrink-0 text-xs font-normal text-muted">· {t("Exemple")}</span>}
          </span>
          <span className="block text-sm font-medium text-accent">
            {availabilityWhen(a, locale, t)}{where && ` · ${where}`}
            {typeof a.distanceKm === "number" && ` · ${t("à {d}", { d: formatKm(a.distanceKm) })}`}
          </span>
          {envies && <span className="block truncate text-sm text-muted">{t("Envie de : {x}", { x: envies })}</span>}
        </span>
      </Link>
      {a.note && <p className="line-clamp-2 text-sm text-ink-2">« {t(a.note)} »</p>}
      <div className="mt-auto pt-1">
        {a.isMine ? (
          <p className="text-xs text-muted">{t("C'est ta dispo")}</p>
        ) : a.isDemo && demoLabelsVisible ? (
          <p className="text-xs text-muted">{t("Dispo d'exemple, pour montrer l'app.")}</p>
        ) : (
          <Link href={`/moments/nouveau?dispo=${a.id}`} className="btn-secondary w-full">
            <Plus size={16} /> {t("Lui proposer un Moment")}
          </Link>
        )}
      </div>
    </article>
  );
}

/** Mes disponibilités : publier, modifier, masquer, supprimer. */
type Prefill = { date?: string; slot?: string; city?: string; area?: string; categories?: string[]; note?: string };

export function MyAvailabilities({
  initial,
  defaultCity,
  timezone,
  dates,
  prefill,
  showAdult = false,
  maxActive,
  tier,
  userId,
}: {
  userId: string;
  showAdult?: boolean;
  maxActive: number;
  tier: "free" | "plus" | "black";
  initial: AvailabilityDTO[];
  defaultCity: string;
  timezone: string;
  dates: { value: string; label: string }[];
  prefill?: Prefill | null;
}) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [editing, setEditing] = useState<string | "new" | null>(prefill ? "new" : null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [swap, setSwap] = useState<{ id: string; activeId: string } | null>(null);
  const [draft, setDraft] = useState<Values | null>(null);
  const [stamp, showStamp] = useStamp();
  const max = maxActive;
  const activeCount = items.filter((x) => !x.hidden).length;

  // Brouillon gardé pendant le choix (modifier l'actuelle, ou passer à Upclose+), au retour du paiement
  // et après la vérification du profil. Il est propre à chaque compte (appareil partagé).
  const draftKey = `${DRAFT_KEY}_${userId}`;
  // Un lien « Je suis dispo » sans détails ne doit pas masquer le brouillon.
  const prefillHasDetails = !!prefill && Object.values(prefill).some((x) => (Array.isArray(x) ? x.length > 0 : !!x));
  useEffect(() => {
    clearDraft(DRAFT_KEY); // ancien brouillon commun à tous les comptes
    const d = readDraft(draftKey);
    if (d && !prefillHasDetails) {
      setDraft(d);
      setEditing((e) => e ?? "new");
    }
  }, [draftKey, prefillHasDetails]);

  async function patch(id: string, body: Record<string, unknown>) {
    setBusy(id);
    setError(null);
    setSwap(null);
    const res = await api<AvailabilityDTO>(`/api/availabilities/${id}`, { method: "PATCH", body });
    setBusy(null);
    if (!res.ok) {
      if (res.error.code === "AVAILABILITY_LIMIT" && res.error.details?.activeId) setSwap({ id, activeId: res.error.details.activeId });
      return setError(res.error.message);
    }
    setItems((p) =>
      p.map((x) => (x.id === id ? res.data : body.replaceId && x.id === body.replaceId ? { ...x, hidden: true } : x)),
    );
    router.refresh();
  }

  async function remove(id: string) {
    if (!window.confirm(t("Supprimer cette disponibilité ?"))) return;
    setBusy(id);
    const res = await api(`/api/availabilities/${id}`, { method: "DELETE" });
    setBusy(null);
    if (!res.ok) return setError(res.error.message);
    setItems((p) => p.filter((x) => x.id !== id));
    router.refresh();
  }

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="mine-title">
      {stamp}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="mine-title" className="font-display text-xl">{t("Tes dispos")}</h2>
          {items.length === 0 && editing !== "new" && <p className="mt-1 max-w-md text-sm text-muted">{t("Dis quand tu es libre : on pourra t'inviter.")}</p>}
        </div>
        {editing !== "new" && (
          <button type="button" className="btn-primary" onClick={() => setEditing("new")}>
            <Plus size={16} /> {t("Je suis dispo")}
          </button>
        )}
      </div>

      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      {swap && (
        <button type="button" className="btn-secondary mt-2" onClick={() => patch(swap.id, { hidden: false, replaceId: swap.activeId })}>
          {t("Activer celle-ci à la place de l'actuelle")}
        </button>
      )}
      {items.some((x) => x.hidden) && activeCount >= max && tier === "free" && (
        <p className="mt-3 rounded-2xl bg-surface-2/70 px-4 py-3 text-sm text-ink-2">
          {t("Avec l'offre gratuite, une seule dispo est active à la fois. Tes autres dispos sont gardées en brouillon : touche « Activer » sur celle que tu préfères garder.")}
        </p>
      )}

      {editing === "new" && (
        <div className="mt-5">
          <AvailabilityEditor
            key={draft ? "brouillon" : "nouvelle"}
            draftKey={draftKey}
            dates={dates}
            tier={tier}
            onEditActive={(activeId) => {
              setDraft(readDraft(draftKey));
              setEditing(activeId);
            }}
            initial={draft && dates.some((d) => d.value === draft.date) ? draft : {
              date: prefill?.date && dates.some((d) => d.value === prefill.date) ? prefill.date : dates[0]?.value ?? "",
              slot: prefill?.slot ?? "evening",
              startTime: slotTimes(prefill?.slot ?? "evening").start,
              endTime: slotTimes(prefill?.slot ?? "evening").end,
              city: prefill?.city || defaultCity,
              area: prefill?.area ?? "",
              categories: prefill?.categories ?? [],
              note: prefill?.note ?? "",
            }}
            hasDraft={!!draft}
            timezone={timezone}
            showAdult={showAdult}
            onCancel={() => {
              clearDraft(draftKey);
              setDraft(null);
              setEditing(null);
            }}
            onSaved={(a, replacedId) => {
              clearDraft(draftKey);
              setDraft(null);
              setItems((p) => [...p.filter((x) => x.id !== replacedId), a].sort((x, y) => x.startsAt.localeCompare(y.startsAt)));
              setEditing(null);
              showStamp(t("C'est noté !"), t("On peut t'inviter"));
              router.refresh();
            }}
          />
        </div>
      )}

      {items.length > 0 && (
        <ul className="mt-5 space-y-3">
          {items.map((a) =>
            editing === a.id ? (
              <li key={a.id}>
                <AvailabilityEditor
                  id={a.id}
                  draftKey={draftKey}
                  dates={dates.some((d) => d.value === a.date) ? dates : [{ value: a.date, label: a.date }, ...dates]}
                  tier={tier}
                  initial={{ date: a.date, slot: a.slot, startTime: a.startTime, endTime: a.endTime, city: a.city, area: a.area, categories: a.categories, note: a.note }}
                  timezone={a.timezone}
                  showAdult={showAdult}
                  onCancel={() => setEditing(null)}
                  onSaved={(n) => {
                    setItems((p) => p.map((x) => (x.id === n.id ? n : x)));
                    setEditing(draft ? "new" : null);
                    router.refresh();
                  }}
                />
              </li>
            ) : (
              <li key={a.id} className={`flex flex-wrap items-center gap-3 rounded-2xl border border-border p-3 ${a.hidden ? "opacity-60" : ""}`}>
                <CalendarHeart size={20} className="shrink-0 text-primary" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{availabilityWhen(a, locale, t)}</p>
                  <p className="truncate text-sm text-muted">
                    {[a.area, a.city].filter(Boolean).join(", ")}
                    {a.categories.length > 0 && ` · ${a.categories.map((c) => t(categoryLabel(c))).join(", ")}`}
                  </p>
                  {a.hidden ? (
                    <p className="text-xs font-medium text-warn">{t("Brouillon : personne ne la voit")}</p>
                  ) : (
                    <p className="text-xs text-muted">{t("Active jusqu'à {when}", { when: `${dayLabel(a.endsAt, a.timezone, locale, t).toLowerCase()} ${formatMomentTime(a.endsAt, a.timezone, locale)}` })}</p>
                  )}
                </div>
                <div className="flex gap-1">
                  <IconBtn label={t("Modifier")} onClick={() => setEditing(a.id)} disabled={busy === a.id}><Pencil size={16} /></IconBtn>
                  <IconBtn label={a.hidden ? t("Activer") : t("Masquer")} onClick={() => patch(a.id, { hidden: !a.hidden })} disabled={busy === a.id}>
                    {busy === a.id ? <Loader2 size={16} className="animate-spin" /> : a.hidden ? <Eye size={16} /> : <EyeOff size={16} />}
                  </IconBtn>
                  <IconBtn label={t("Supprimer")} onClick={() => remove(a.id)} disabled={busy === a.id}><Trash2 size={16} /></IconBtn>
                </div>
              </li>
            ),
          )}
        </ul>
      )}
      <p className="mt-3 text-xs text-muted">
        {max === 1 ? t("Offre gratuite : une dispo active à la fois. Dès qu'elle expire ou que tu la supprimes, tu peux en publier une autre.") : t("{n} dispos actives à la fois maximum.", { n: max })}
      </p>
    </section>
  );
}

function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} className="inline-flex h-10 w-10 items-center justify-center rounded-full text-ink-2 hover:bg-surface-2 disabled:opacity-50">
      {children}
    </button>
  );
}

const DRAFT_KEY = "upclose_dispo_draft";
function readDraft(key: string): Values | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Values) : null;
  } catch {
    return null;
  }
}
function saveDraft(key: string, v: Values) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {}
}
function clearDraft(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {}
}

function AvailabilityEditor({
  id,
  initial,
  dates,
  timezone,
  onCancel,
  onSaved,
  onEditActive,
  hasDraft = false,
  tier,
  showAdult = false,
  draftKey,
}: {
  draftKey: string;
  showAdult?: boolean;
  id?: string;
  initial: Values;
  dates: { value: string; label: string }[];
  timezone: string;
  tier: "free" | "plus" | "black";
  hasDraft?: boolean;
  onCancel: () => void;
  onSaved: (a: AvailabilityDTO, replacedId?: string) => void;
  onEditActive?: (activeId: string) => void;
}) {
  const router = useRouter();
  const [limit, setLimit] = useState<{ activeId: string; message: string } | null>(null);
  const t = useT();
  const grammar = useGrammar();
  const [v, setV] = useState<Values>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Values>(k: K, val: Values[K]) => {
    setV((p) => ({ ...p, [k]: val }));
    setErrors((e) => ({ ...e, [k]: "" }));
  };
  const uid = id ?? "new";
  // Nouvelle dispo : trois petites questions, une par écran. En modification ou après une erreur, tout est visible.
  const [step, setStep] = useState(id || hasDraft ? 0 : 1);
  const show = (n: number) => step === 0 || step === n;
  const slotOn = (s: { start: string; end: string }) => v.startTime === s.start && v.endTime === s.end;

  async function save(replaceId?: string) {
    setBusy(true);
    setError(null);
    setLimit(null);
    const { slot: _slot, ...rest } = v;
    void _slot;
    const body = { ...rest, timezone, ...(replaceId ? { replaceId } : {}) };
    const res = id
      ? await api<AvailabilityDTO>(`/api/availabilities/${id}`, { method: "PATCH", body })
      : await api<AvailabilityDTO>("/api/availabilities", { body });
    setBusy(false);
    if (!res.ok) {
      if (!id && res.error.code === "AVAILABILITY_LIMIT" && res.error.details?.activeId) {
        // La nouvelle dispo est gardée en brouillon pendant que la personne choisit.
        saveDraft(draftKey, v);
        return setLimit({ activeId: res.error.details.activeId, message: res.error.message });
      }
      if (res.error.code === "CERTIFICATION_REQUIRED") {
        // La dispo est gardée en brouillon : on la retrouve après la vérification.
        saveDraft(draftKey, v);
        return router.push(`/moi/certification?retour=${encodeURIComponent("/dispos")}`);
      }
      if (res.error.code === "CERTIFICATION_PENDING") {
        saveDraft(draftKey, v);
        return setError(`${res.error.message} ${t("Ta dispo est gardée en brouillon : publie-la dès que c'est validé.")}`);
      }
      setErrors(res.error.details ?? {});
      setStep(0);
      return setError(res.error.message);
    }
    onSaved(res.data, replaceId);
  }

  return (
    <form
      className="space-y-4 rounded-2xl border border-accent/40 bg-surface-2/40 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (step > 0 && step < 3) setStep(step + 1);
        else save();
      }}
      noValidate
    >
      {hasDraft && !id && <p className="rounded-xl bg-surface-2 px-3 py-2 text-sm text-ink-2">{t("Ton brouillon de dispo t'attendait : vérifie-le puis publie-le.")}</p>}
      {error && <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
      {limit && (
        <div role="alert" className="space-y-3 rounded-2xl border border-accent/50 bg-surface p-4">
          <p className="text-sm text-ink-2">{limit.message}</p>
          <p className="text-xs text-muted">{t("Ta nouvelle dispo est gardée en brouillon.")}</p>
          <div className="grid gap-2">
            <button type="button" className="btn-secondary" onClick={() => onEditActive?.(limit.activeId)}>{t("Modifier ma dispo actuelle")}</button>
            {tier === "free" && (
              <button type="button" className="btn-secondary" onClick={() => save(limit.activeId)} disabled={busy}>{t("La remplacer par la nouvelle")}</button>
            )}
            {tier === "free" && (
              <button type="button" className="btn-primary" onClick={() => router.push("/premium?retour=/dispos")}>{t("Découvrir Upclose+ (jusqu'à 5 dispos)")}</button>
            )}
          </div>
        </div>
      )}
      {step > 0 && (
        <div className="flex gap-1.5" aria-hidden>
          {[1, 2, 3].map((n) => <i key={n} className={`h-1.5 flex-1 rounded-full ${n <= step ? "bg-lilac" : "bg-surface-2"}`} />)}
        </div>
      )}
      {show(1) && (
        <div className="space-y-4">
          {step > 0 && <h3 className="font-display text-2xl">{t("Quand es-tu libre ?")}</h3>}
          <div>
            <span className={step > 0 ? "sr-only" : "field-label"} id={`${uid}-day`}>{t("Quel jour ?")}</span>
            <div className="scroll-row -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="radiogroup" aria-labelledby={`${uid}-day`}>
              {dates.map((d) => (
                <button key={d.value} type="button" role="radio" aria-checked={v.date === d.value} onClick={() => set("date", d.value)} className={`chip shrink-0 ${v.date === d.value ? "chip-active" : ""}`}>
                  {d.label}
                </button>
              ))}
            </div>
            {errors.date && <p className="field-error">{errors.date}</p>}
          </div>
          <div>
            <span className={step > 0 ? "sr-only" : "field-label"} id={`${uid}-slot`}>{t("Quand ?")}</span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-labelledby={`${uid}-slot`}>
              {availabilitySlots.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={slotOn(s)}
                  onClick={() => {
                    setV((p) => ({ ...p, slot: s.id, startTime: s.start, endTime: s.end }));
                    setErrors((e) => ({ ...e, slot: "", startTime: "", endTime: "" }));
                    if (step === 1) setStep(2);
                  }}
                  className={`flex min-h-[72px] flex-col items-start justify-between rounded-2xl p-3 text-left font-bold transition-transform active:scale-95 ${slotOn(s) ? "bg-paper text-night" : "bg-surface-2 text-ink"}`}
                >
                  <span aria-hidden className="text-2xl leading-none">{slotEmoji[s.id] ?? "🕒"}</span>
                  <span className="text-[15px] leading-tight">{t(s.label)} <span className={`block text-xs font-semibold ${slotOn(s) ? "text-night/60" : "text-muted"}`}>{s.start}–{s.end}</span></span>
                </button>
              ))}
            </div>
            <details className="mt-3" open={step === 0}>
              <summary className="cursor-pointer text-sm font-semibold text-muted">{t("Préciser mes heures")}</summary>
              <div className="mt-2 grid grid-cols-[auto_1fr_auto_1fr] items-center gap-2 text-sm">
                <label htmlFor={`${uid}-from`}>{t("De")}</label>
                <input id={`${uid}-from`} type="time" step={900} className="input min-w-0 !px-2" value={v.startTime} onChange={(e) => set("startTime", e.target.value)} aria-invalid={!!errors.startTime} />
                <label htmlFor={`${uid}-to`}>{t("à")}</label>
                <input id={`${uid}-to`} type="time" step={900} className="input min-w-0 !px-2" value={v.endTime} onChange={(e) => set("endTime", e.target.value)} aria-invalid={!!errors.endTime} />
              </div>
            </details>
            {(errors.slot || errors.startTime || errors.endTime) && <p className="field-error">{errors.slot || errors.startTime || errors.endTime}</p>}
          </div>
        </div>
      )}
      {show(2) && (
        <div className="space-y-3">
          {step > 0 && <h3 className="font-display text-2xl">{t("Envie de quoi ?")}</h3>}
          <span className={step > 0 ? "field-help !mt-0 block" : "field-label"} id={`${uid}-cats`}>{step > 0 ? t("Jusqu'à 4 envies, ou aucune si tout te va.") : <>{t("Envie de…")} <span className="font-normal text-muted">{t("(4 max., facultatif)")}</span></>}</span>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="group" aria-labelledby={`${uid}-cats`}>
            {categories.filter((c) => c.id !== "other" && (showAdult || c.id !== "adult" || v.categories.includes(c.id))).map((c) => {
              const on = v.categories.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set("categories", on ? v.categories.filter((x) => x !== c.id) : v.categories.length >= 4 ? v.categories : [...v.categories, c.id])}
                  className={`flex min-h-[72px] flex-col items-start justify-between gap-1 rounded-2xl p-2.5 text-left text-[13px] font-bold leading-tight transition-transform active:scale-95 ${on ? "bg-lilac text-night" : "bg-surface-2 text-ink"}`}
                >
                  <span aria-hidden className="text-2xl leading-none">{categoryEmoji[c.id] ?? "✨"}</span>
                  {t(c.label)}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {show(3) && (
        <div className="space-y-4">
          {step > 0 && <h3 className="font-display text-2xl">{t("Où ça ?")}</h3>}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={`${uid}-city`} className="field-label">{t("Ville")}</label>
              <input id={`${uid}-city`} list="dispo-cities" className="input" value={v.city} onChange={(e) => set("city", e.target.value)} aria-invalid={!!errors.city} />
              <datalist id="dispo-cities">{productConfig.cities.map((c) => <option key={c} value={c} />)}</datalist>
              {errors.city && <p className="field-error">{errors.city}</p>}
            </div>
            <div>
              <label htmlFor={`${uid}-area`} className="field-label">{t("Quartier")} <span className="font-normal text-muted">{t("(facultatif)")}</span></label>
              <input id={`${uid}-area`} className="input" value={v.area} onChange={(e) => set("area", e.target.value)} placeholder={t("Ex. : {area}", { area: areaExample(v.city) })} />
            </div>
          </div>
          <div>
            <label htmlFor={`${uid}-note`} className="field-label">{t("Un mot")} <span className="font-normal text-muted">{t("(facultatif)")}</span></label>
            <input id={`${uid}-note`} className="input" maxLength={200} value={v.note} onChange={(e) => set("note", e.target.value)} placeholder={t("Ex. : Partant(e) pour un apéro ou une expo", { _g: grammar })} />
            <p className="field-help">{t("Ne donne jamais ton adresse ici : seuls la ville et le quartier sont affichés.")}</p>
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-secondary flex-1" onClick={() => (step > 1 ? setStep(step - 1) : onCancel())} disabled={busy}>{step > 1 ? t("Retour") : t("Annuler")}</button>
        {step > 0 && step < 3 ? (
          <button key="next" type="button" className="btn-primary flex-[2]" onClick={() => setStep(step + 1)}>
            {step === 2 && v.categories.length === 0 ? t("Tout me va") : t("Suivant")} <ArrowRight size={16} />
          </button>
        ) : (
          <button key="submit" type="submit" className="btn-primary flex-[2]" disabled={busy}>
            {busy && <Loader2 size={16} className="animate-spin" />} {id ? t("Enregistrer") : t("Je suis dispo")}
          </button>
        )}
      </div>
    </form>
  );
}
