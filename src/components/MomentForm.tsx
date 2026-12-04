"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { coverFor, galleryUrl, galleryUrls } from "@/lib/gallery";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ChevronDown, Eye, ImagePlus, Loader2, Minus, Plus, Send, Type, Video, X } from "lucide-react";
import { categories, categoryLabel, productConfig, vibeSuggestions, visibilityInfo } from "@/config/product";
import { api } from "@/lib/client";
import { zonedLocalToUtc } from "@/lib/time";
import { shrinkForUpload } from "@/lib/image-client";
import { uploadMomentVideo } from "@/lib/video-client";
import type { MomentCardDTO, PersonSummary } from "@/server/types";
import type { DispoSnapshot } from "@/server/availability";
import { DispoQuote } from "./DispoQuote";
import { PlaceSearch } from "./PlaceSearch";
import { Avatar } from "./Avatar";
import { MomentCard } from "./MomentCard";
import { areaExample } from "@/lib/area-example";
import { momentSuggestions } from "@/config/fun";
import { Picto } from "./Picto";
import { useT } from "./I18nProvider";
import { isMeaningfulTitle, TITLE_HELP } from "@/lib/validation";

/** Lieu privé probable : on rappelle doucement le conseil « lieu public pour une première rencontre ». */
const PRIVATE_PLACE = /(chez moi|chez nous|mon appart|ma maison|à la maison|my place|my home|at home)/i;

export type MomentFormValues = {
  title: string;
  description: string;
  category: string;
  vibeTags: string[];
  mediaType: "IMAGE" | "VIDEO" | "TEXT";
  mediaUrl: string | null;
  posterUrl: string | null;
  textTheme: string | null;
  city: string;
  area: string;
  placeName: string;
  address: string | null;
  addressMembersOnly: boolean;
  startsAtLocal: string;
  endsAtLocal: string;
  timezone: string;
  capacity: number;
  visibility: "PUBLIC" | "REQUEST" | "INVITE_ONLY" | "PRIVATE";
  showAttendees: boolean;
  blackOnly?: boolean;
  /** Point exact choisi dans les suggestions de lieux. */
  lat?: number | null;
  lng?: number | null;
  /** Qui le voit en premier : tout le monde, mes gens d'abord (2 h), ou seulement mes gens. */
  circle?: "ALL" | "FIRST" | "ONLY";
  circleGroupId?: string | null;
};

/** Les gens que je suis et mes groupes, pour le choix « Qui le voit en premier ? ». */
export type CircleChoice = { count: number; groups: { id: string; name: string; count: number }[] };

/** Personne à inviter quand le Moment est proposé à partir de sa disponibilité. */
export type Invitee = PersonSummary & { slotLabel: string; dispo: DispoSnapshot };

const themes = ["dusk", "ocean", "citrus", "plum", "forest", "ink"] as const;

const galleryCovers = [
  "sunset-1", "sunset-2", "dinner-1", "dinner-2", "coffee-1", "coffee-2", "brunch-1", "gallery-1",
  "gallery-2", "walk-1", "walk-2", "sport-1", "sport-2", "party-1", "party-2", "drinks-1", "drinks-2", "boat-1",
];

const ADVANCED_FIELDS = ["endsAtLocal", "address", "vibeTags"];

export function MomentForm({
  mode,
  momentId,
  initial,
  status,
  host,
  invitee,
  quickDates = [],
  memberVideos = true,
  showAdult = false,
  canBlackOnly = false,
  circleChoice = null,
}: {
  mode: "create" | "edit";
  momentId?: string;
  initial: MomentFormValues;
  status?: "DRAFT" | "PUBLISHED" | "CANCELLED";
  host: MomentCardDTO["host"];
  invitee?: Invitee | null;
  /** Raccourcis de date (« Ce soir 19 h », « Demain 19 h »…) calculés côté serveur dans le fuseau du lieu. */
  quickDates?: { label: string; value: string }[];
  memberVideos?: boolean;
  /** Catégorie Adulte 18+ proposée seulement aux personnes qui ont activé l'espace adulte. */
  showAdult?: boolean;
  /** Option « Réservé aux membres Black », proposée aux hôtes Upclose Black. */
  canBlackOnly?: boolean;
  /** Proposé à la création, quand l'hôte suit au moins une personne. */
  circleChoice?: CircleChoice | null;
}) {
  const router = useRouter();
  const t = useT();
  const [v, setV] = useState<MomentFormValues>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Création : une étape à la fois (l'idée, quand et où, visuel, qui peut venir). Tout s'affiche en cas d'erreur.
  const [step, setStep] = useState(1);
  const [showAll, setShowAll] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [premiumLink, setPremiumLink] = useState<string | null>(null);
  const [busy, setBusy] = useState<"draft" | "publish" | "upload" | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [tagInput, setTagInput] = useState("");
  const [inviteOn, setInviteOn] = useState(!!invitee);
  const [inviteMsg, setInviteMsg] = useState(invitee ? t("J'ai vu ta dispo ({slot}) : ça te dit ?", { slot: invitee.slotLabel }) : "");
  const [showPreview, setShowPreview] = useState(false);
  const [advanced, setAdvanced] = useState(
    mode === "edit" && (!!initial.endsAtLocal || !!initial.address || initial.vibeTags.length > 0 || !initial.showAttendees),
  );
  const photoRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (showPreview && !d.open) d.showModal();
    if (!showPreview && d.open) d.close();
  }, [showPreview]);

  const set = <K extends keyof MomentFormValues>(k: K, val: MomentFormValues[K]) => {
    setV((p) => ({ ...p, [k]: val }));
    setErrors((e) => {
      const n = { ...e };
      delete n[k as string];
      return n;
    });
  };

  function addTag(raw: string) {
    const tag = raw.trim().toLowerCase().replace(/^#/, "");
    if (tag.length < 2 || v.vibeTags.includes(tag) || v.vibeTags.length >= 6) return;
    set("vibeTags", [...v.vibeTags, tag]);
    setTagInput("");
  }

  async function uploadPhoto(file: File) {
    setBusy("upload");
    setErrors((e) => ({ ...e, mediaUrl: "" }));
    const fd = new FormData();
    fd.set("file", await shrinkForUpload(file));
    fd.set("purpose", "cover");
    try {
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const json = await res.json();
      if (!json.ok) setErrors((e) => ({ ...e, mediaUrl: json.error.message }));
      else setV((p) => ({ ...p, mediaType: "IMAGE", mediaUrl: json.data.url, posterUrl: null }));
    } catch {
      setErrors((e) => ({ ...e, mediaUrl: t("Envoi impossible. Vérifie ta connexion.") }));
    }
    setBusy(null);
  }

  async function uploadVideo(file: File) {
    setBusy("upload");
    setProgress(0);
    setErrors((e) => ({ ...e, mediaUrl: "" }));
    const res = await uploadMomentVideo(file, t, setProgress);
    if (!res.ok) setErrors((e) => ({ ...e, mediaUrl: res.message }));
    else setV((p) => ({ ...p, mediaType: "VIDEO", mediaUrl: res.url, posterUrl: res.posterUrl }));
    setBusy(null);
    setProgress(null);
  }

  // Brouillon déjà enregistré pendant cette création (vérification en cours, offre…) : on le met à jour au lieu d'en créer un autre.
  const [savedDraftId, setSavedDraftId] = useState<string | null>(null);
  const targetId = momentId ?? savedDraftId;

  async function submit(publish: boolean) {
    setBusy(publish ? "publish" : "draft");
    setFormError(null);
    // L'ambiance est facultative : sans elle, on compose une phrase courte à partir du titre.
    const autoDesc = v.description.trim().length >= 10 ? v.description : `${v.title.trim()} · ${t(categoryLabel(v.category))}${v.placeName.trim() ? ` · ${v.placeName.trim()}` : ""}`.padEnd(10, ".");
    const body = { ...v, description: autoDesc, endsAtLocal: v.endsAtLocal || null, address: v.address || null, publish };
    const save = (b: typeof body) =>
      targetId ? api<{ id: string }>(`/api/moments/${targetId}`, { method: "PATCH", body: b }) : api<{ id: string }>("/api/moments", { body: b });
    const keepDraft = async () => {
      const saved = await save({ ...body, publish: false });
      const id = saved.ok ? saved.data.id : targetId;
      if (id && mode === "create") setSavedDraftId(id);
      return id ?? null;
    };
    const res = await save(body);
    if (!res.ok) {
      setBusy(null);
      const details = res.error.details ?? {};
      setErrors(details);
      setShowAll(true);
      if (Object.keys(details).some((k) => ADVANCED_FIELDS.includes(k))) setAdvanced(true);
      setFormError(res.error.message);
      setPremiumLink(null);
      if (res.error.code === "CERTIFICATION_REQUIRED") {
        // On garde le travail en brouillon, puis on lance la vérification du profil.
        const draftId = await keepDraft();
        router.push(`/moi/certification${draftId ? `?retour=${encodeURIComponent(`/moments/${draftId}/modifier`)}` : ""}`);
        return;
      }
      if (res.error.code === "CERTIFICATION_PENDING") {
        const draftId = await keepDraft();
        if (draftId) setFormError(`${res.error.message} ${t("Ton Moment est gardé en brouillon : tu pourras le publier dès que c'est validé.")}`);
      }
      if (res.error.code === "PREMIUM_REQUIRED") {
        // On garde le travail : le Moment est enregistré en brouillon, on y revient après l'achat.
        const draftId = await keepDraft();
        if (draftId) setFormError(`${res.error.message} ${t("Ton Moment est gardé en brouillon.")}`);
        setPremiumLink(`/premium${draftId ? `?retour=${encodeURIComponent(`/moments/${draftId}`)}` : ""}`);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    let suffix = "";
    if (invitee && inviteOn && publish && mode === "create") {
      const inv = await api(`/api/moments/${res.data.id}/invitations`, { body: { username: invitee.username, message: inviteMsg || null, availabilityId: invitee.dispo.availabilityId } });
      suffix = inv.ok ? "?invitation=envoyee" : "?invitation=echec";
    }
    setBusy(null);
    router.push(`/moments/${res.data.id}${suffix}`);
    router.refresh();
  }

  const preview: MomentCardDTO = {
    id: "apercu",
    title: v.title || t("Titre de ton Moment"),
    description: v.description,
    category: v.category,
    vibeTags: v.vibeTags,
    mediaType: v.mediaType,
    mediaUrl: v.mediaUrl,
    posterUrl: v.posterUrl,
    textTheme: v.textTheme,
    city: v.city || t("Ville"),
    area: v.area,
    placeName: v.placeName,
    startsAt: safeIso(v.startsAtLocal, v.timezone),
    endsAt: null,
    timezone: v.timezone,
    capacity: Number(v.capacity) || 1,
    acceptedCount: 0,
    spotsLeft: Number(v.capacity) || 1,
    status: "PUBLISHED",
    visibility: v.visibility,
    phase: "upcoming",
    isAdult: v.category === "adult",
    isDemo: false,
    host,
    attendeesPreview: [],
    viewerMembership: null,
    isHost: true,
  };

  const err = (k: string) => (errors[k] ? <p className="field-error" id={`${k}-error`}>{errors[k]}</p> : null);
  const isPublished = status === "PUBLISHED";
  const stepper = mode === "create" && !isPublished && !showAll;
  const show = (n: number) => !stepper || step === n;
  /** Ce qui bloque l'étape en cours : on ne passe pas à la suite avec un titre comme « MMM » ou sans lieu. */
  const stepErrors = (n: number): Record<string, string> => {
    const e: Record<string, string> = {};
    if (n === 1 && !isMeaningfulTitle(v.title)) e.title = t(TITLE_HELP);
    if (n === 2) {
      if (!v.startsAtLocal || new Date(safeIso(v.startsAtLocal, v.timezone)).getTime() <= Date.now()) e.startsAtLocal = t("Choisis un jour et une heure à venir.");
      if (v.city.trim().length < 2) e.city = t("Indique une ville.");
      if (!v.placeName.trim() && !v.area.trim()) e.placeName = t("Indique un lieu ou au moins un quartier.");
    }
    return e;
  };
  const goStep = (n: number) => {
    if (n > step) {
      const e = stepErrors(step);
      if (Object.keys(e).length) {
        setErrors(e);
        document.getElementById(Object.keys(e)[0])?.focus();
        return;
      }
      setErrors({});
    }
    setStep(n);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  /** Choisir une envie remplit aussi un titre proposé (tant que le titre n'a pas été écrit à la main). */
  const pickCategory = (c: string) => {
    const idea = momentSuggestions("", c)[0]?.title;
    const typed = v.title.trim() && !momentSuggestions("", v.category).some((i) => t(i.title) === v.title);
    setV((p) => {
      // Photo par défaut de l'envie, tant que la personne n'a pas mis la sienne.
      const ownPhoto = p.mediaType === "VIDEO" || (p.mediaType === "IMAGE" && !!p.mediaUrl && !galleryUrls.has(p.mediaUrl) && !p.mediaUrl.startsWith("/demo/"));
      return { ...p, category: c, title: typed || !idea ? p.title : t(idea), ...(ownPhoto ? {} : { mediaType: "IMAGE" as const, mediaUrl: coverFor(c), posterUrl: null }) };
    });
    setErrors((e) => ({ ...e, category: "", title: "" }));
  };
  /** Publication express : l'envie, le titre proposé, quand et où, et c'est en ligne. Le reste garde ses réglages par défaut. */
  const quickPublish = () => {
    const e = { ...stepErrors(1), ...stepErrors(2) };
    if (Object.keys(e).length) {
      setErrors(e);
      document.getElementById(Object.keys(e)[0] === "placeName" ? "placeNameQuick" : Object.keys(e)[0])?.focus();
      return;
    }
    submit(true);
  };
  const cap = Number(v.capacity) || 1;
  const hasAddress = !!(v.address ?? "").trim();

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <form
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (stepper && step < 4) goStep(step + 1);
          else submit(true);
        }}
        noValidate
      >
        {formError && (
          <div role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">
            {formError}
            {premiumLink && <> <Link href={premiumLink} className="font-semibold underline">{t("Voir Upclose+")}</Link></>}
          </div>
        )}

        {invitee && (
          <section className="card border-accent/40 p-5" aria-label={t("Invitation")}>
            <div className="flex items-center gap-3">
              <Avatar person={invitee} size="md" />
              <div className="min-w-0">
                <p className="font-semibold">{t("Tu proposes un Moment à {name}", { name: invitee.name })}</p>
              </div>
            </div>
            <DispoQuote dispo={invitee.dispo} title={t("Sa dispo")} className="mt-3" />
            <label className="mt-4 flex items-start gap-3 text-sm">
              <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[var(--color-accent)]" checked={inviteOn} onChange={(e) => setInviteOn(e.target.checked)} />
              <span>
                <strong>{t("L'inviter dès que je publie")}</strong>
                <span className="block text-muted">{t("{name} reçoit une invitation et choisit librement d'accepter ou non.", { name: invitee.name.split(" ")[0] })}</span>
              </span>
            </label>
            {inviteOn && (
              <div className="mt-3">
                <label htmlFor="inviteMsg" className="field-label">{t("Petit mot")} <span className="font-normal text-muted">{t("(facultatif)")}</span></label>
                <input id="inviteMsg" className="input" maxLength={280} value={inviteMsg} onChange={(e) => setInviteMsg(e.target.value)} />
              </div>
            )}
          </section>
        )}

        {stepper && (
          <div className="space-y-2" aria-live="polite">
            <div className="flex gap-1.5" aria-hidden>
              {[1, 2, 3, 4].map((n) => <i key={n} className={`h-1.5 flex-1 rounded-full ${n <= step ? "bg-ink" : "bg-surface-2"}`} />)}
            </div>
            <p className="text-sm font-semibold text-muted">{t("Étape {n} sur {total}", { n: step, total: 4 })}</p>
          </div>
        )}

        {show(1) && <Section n={1} title={t("L'idée")}>
          <div>
            <span className="field-label" id="cat-label">{t("Type de Moment")}</span>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="radiogroup" aria-labelledby="cat-label">
              {categories.filter((c) => showAdult || c.id !== "adult" || v.category === "adult").map((c) => (
                <button key={c.id} type="button" role="radio" aria-checked={v.category === c.id} onClick={() => pickCategory(c.id)} className={`flex min-h-[76px] flex-col items-start justify-between gap-1 rounded-2xl p-2.5 text-left text-[13px] font-bold leading-tight transition-transform active:scale-95 ${v.category === c.id ? "bg-paper text-night" : "bg-surface-2 text-ink"}`}>
                  <Picto name={c.id} size={28} />
                  {t(c.label)}
                </button>
              ))}
            </div>
            {err("category")}
          </div>
          <div>
            <label htmlFor="title" className="field-label">{t("Titre")}</label>
            <input id="title" className="input" maxLength={80} value={v.title} onChange={(e) => set("title", e.target.value)} placeholder={t("Ex. : Sunset + verre sur la plage")} aria-invalid={!!errors.title} aria-describedby={errors.title ? "title-error" : undefined} />
            {err("title")}
            {(() => {
              // Suggestions en direct : selon ce que tu tapes, puis l'envie choisie. Un appui remplit tout.
              const ideas = momentSuggestions(v.title, v.category);
              return ideas.length > 0 ? (
                <div className="mt-2" aria-live="polite">
                  <p className="mb-1.5 text-xs font-semibold text-muted">{v.title.trim() ? t("Ça te dit ?") : t("Idées de Moments")}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {ideas.map((idea) => (
                      <button key={idea.title} type="button" className="chip !min-h-9 text-sm" onClick={() => setV((p) => ({ ...p, title: t(idea.title), category: idea.category }))}>
                        <Picto name={idea.category} size={18} /> {t(idea.title)}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null;
            })()}
          </div>
          {stepper && !invitee && (
            <div className="space-y-3 rounded-3xl border border-border p-4" aria-labelledby="express-title">
              <div>
                <p id="express-title" className="font-semibold">{t("Publier tout de suite")}</p>
                <p className="text-sm text-muted">{t("Choisis quand et où, c'est en ligne. Photo, places et qui peut venir restent réglés par défaut, tu pourras les changer ensuite.")}</p>
              </div>
              {quickDates.length > 0 && (
                <div className="flex flex-wrap gap-1.5" aria-label={t("Quand")}>
                  {quickDates.map((q) => {
                    const on = v.startsAtLocal.slice(0, 16) === q.value.slice(0, 16);
                    return (
                      <button key={q.value} type="button" aria-pressed={on} className={`chip !min-h-9 text-sm ${on ? "chip-active" : ""}`} onClick={() => set("startsAtLocal", q.value.slice(0, 16))}>
                        {q.label}
                      </button>
                    );
                  })}
                </div>
              )}
              {errors.startsAtLocal && <p className="field-error">{errors.startsAtLocal}</p>}
              <PlaceSearch
                id="placeNameQuick"
                value={v.placeName}
                city={v.city}
                picked={typeof v.lat === "number"}
                onType={(x) => setV((p) => ({ ...p, placeName: x, lat: null, lng: null }))}
                onPick={(pl) =>
                  setV((p) => ({
                    ...p,
                    placeName: pl.name,
                    area: pl.area || p.area,
                    city: productConfig.cities.find((c) => c.toLowerCase() === pl.city.toLowerCase()) ?? p.city,
                    address: p.address || pl.address || null,
                    lat: pl.lat,
                    lng: pl.lng,
                  }))
                }
                placeholder={t("Où ? Cherche un lieu : bar, plage, café…")}
              />
              {errors.placeName && <p className="field-error">{errors.placeName}</p>}
              <button type="button" className="btn-primary w-full" onClick={quickPublish} disabled={!!busy}>
                {busy === "publish" && <Loader2 size={16} className="animate-spin" />}
                {t("Publier maintenant")}
              </button>
            </div>
          )}
          <div>
            <label htmlFor="description" className="field-label">{t("L'ambiance")} <span className="font-normal text-muted">{t("(facultatif)")}</span></label>
            <textarea id="description" className="input min-h-28" maxLength={2000} value={v.description} onChange={(e) => set("description", e.target.value)} placeholder={t("Ce qu'on va faire, pour qui c'est, ce qu'il faut apporter…")} aria-invalid={!!errors.description} aria-describedby={errors.description ? "description-error" : "description-help"} />
            <p className="field-help" id="description-help">{v.description.length}/2000</p>
            {err("description")}
          </div>
        </Section>}

        {show(2) && <Section n={2} title={t("Quand et où")}>
          <div>
            <label htmlFor="startsAt" className="field-label">{t("Date et heure")}</label>
            {quickDates.length > 0 && (
              <div className="mb-3 grid grid-cols-2 gap-2">
                {quickDates.map((q) => {
                  const day = q.value.slice(0, 10);
                  const on = v.startsAtLocal.slice(0, 10) === day;
                  const label = q.label.replace(/\s*\d{1,2}\s*h$/, "");
                  const picto = /soir/i.test(q.label) && !/demain/i.test(q.label) ? "evening" : /demain|tomorrow/i.test(q.label) ? "tomorrow" : /sam|sat/i.test(q.label) ? "weekend" : "lunch";
                  return (
                    <button key={q.value} type="button" aria-pressed={on} className={`flex min-h-16 items-center gap-2.5 rounded-2xl px-3.5 text-left font-bold transition-transform active:scale-95 ${on ? "bg-paper text-night" : "bg-surface-2 text-ink"}`} onClick={() => set("startsAtLocal", `${day}T${v.startsAtLocal.slice(11, 16) || q.value.slice(11, 16)}`)}>
                      <Picto name={picto} size={28} />
                      {label}
                    </button>
                  );
                })}
              </div>
            )}
            {v.startsAtLocal && (
              <div className="mb-3 flex flex-wrap gap-1.5" aria-label={t("Heure")}>
                {["10:00", "13:00", "17:00", "19:00", "20:00", "21:00", "22:00"].map((h) => {
                  const cur = v.startsAtLocal.slice(11, 16);
                  return (
                    <button key={h} type="button" className={`chip !min-h-9 text-sm ${cur === h ? "chip-active" : ""}`} onClick={() => set("startsAtLocal", `${v.startsAtLocal.slice(0, 10)}T${h}`)}>
                      {h.replace(":00", " h")}
                    </button>
                  );
                })}
              </div>
            )}
            <input id="startsAt" type="datetime-local" className="input sm:max-w-xs" value={v.startsAtLocal} onChange={(e) => set("startsAtLocal", e.target.value)} aria-invalid={!!errors.startsAtLocal} aria-describedby="startsAt-help" />
            <p className="field-help" id="startsAt-help">{t("Heure locale du lieu ({tz}).", { tz: v.timezone.replace("_", " ") })}</p>
            {err("startsAtLocal")}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="city" className="field-label">{t("Ville")}</label>
              <input id="city" list="cities" className="input" value={v.city} onChange={(e) => set("city", e.target.value)} aria-invalid={!!errors.city} />
              <datalist id="cities">{productConfig.cities.map((c) => <option key={c} value={c} />)}</datalist>
              {err("city")}
            </div>
            <div>
              <label htmlFor="area" className="field-label">{t("Quartier ou zone")}</label>
              <input id="area" className="input" value={v.area} onChange={(e) => set("area", e.target.value)} placeholder={t("Ex. : {area}", { area: areaExample(v.city) })} />
            </div>
          </div>
          <div>
            <label htmlFor="placeName" className="field-label">{t("Nom du lieu")} <span className="font-normal text-muted">{t("(visible par tous)")}</span></label>
            <PlaceSearch
              id="placeName"
              value={v.placeName}
              city={v.city}
              picked={typeof v.lat === "number"}
              onType={(x) => setV((p) => ({ ...p, placeName: x, lat: null, lng: null }))}
              onPick={(pl) =>
                setV((p) => ({
                  ...p,
                  placeName: pl.name,
                  area: pl.area || p.area,
                  city: productConfig.cities.find((c) => c.toLowerCase() === pl.city.toLowerCase()) ?? p.city,
                  address: p.address || pl.address || null,
                  lat: pl.lat,
                  lng: pl.lng,
                }))
              }
              placeholder={t("Cherche un lieu : Nobu, plage de Cabopino…")}
              describedBy="placeName-tip"
            />
            <p id="placeName-tip" className={`mt-1.5 text-xs ${PRIVATE_PLACE.test(v.placeName) ? "font-medium text-warn" : "text-muted"}`}>
              {PRIVATE_PLACE.test(v.placeName)
                ? t("Pour une première rencontre, un lieu public met tout le monde plus à l'aise. Tu peux garder ton adresse pour une prochaine fois.")
                : t("Conseil : pour une première rencontre, choisis un lieu public (café, bar, plage, parc).")}
            </p>
            {err("placeName")}
          </div>
        </Section>}

        {show(3) && <Section n={3} title={t("Visuel")}>
          <button
            type="button"
            onClick={() => photoRef.current?.click()}
            disabled={busy === "upload"}
            className="flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-accent/50 bg-surface-2/40 p-4 text-left hover:border-accent"
          >
            <span className="icon-tile h-12 w-12">
              {busy === "upload" ? <Loader2 size={22} className="animate-spin" /> : <ImagePlus size={22} />}
            </span>
            <span className="min-w-0">
              <span className="block font-semibold">{v.mediaType === "IMAGE" && v.mediaUrl && !galleryCovers.some((c) => galleryUrl(c) === v.mediaUrl) ? t("Changer ma photo") : t("Ajouter ma photo")}</span>
              <span className="block text-sm text-muted">{t("Prends-la avec ton téléphone ou choisis-la dans ta galerie. Elle devient la couverture du Moment.")}</span>
              <span className="block text-xs text-muted">{t("JPEG, PNG ou WebP. La localisation GPS de la photo est supprimée.")}</span>
            </span>
          </button>
          <p className="text-xs text-muted">{t("Ou choisis un autre visuel :")}</p>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label={t("Type de visuel")}>
            <button type="button" role="tab" aria-selected={v.mediaType === "IMAGE"} className={`chip ${v.mediaType === "IMAGE" ? "chip-active" : ""}`} onClick={() => setV((p) => ({ ...p, mediaType: "IMAGE", mediaUrl: p.mediaType === "IMAGE" && p.mediaUrl ? p.mediaUrl : galleryUrl(galleryCovers[0]), posterUrl: null }))}><ImagePlus size={15} /> {t("Photo")}</button>
            {memberVideos && (
              <button type="button" role="tab" aria-selected={v.mediaType === "VIDEO"} className={`chip ${v.mediaType === "VIDEO" ? "chip-active" : ""}`} onClick={() => (v.mediaType === "VIDEO" ? null : videoRef.current?.click())}><Video size={15} /> {t("Vidéo")}</button>
            )}
          </div>
          <input ref={photoRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) uploadPhoto(f); }} />
          <input ref={videoRef} type="file" accept="video/mp4,video/quicktime,video/webm" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) uploadVideo(f); }} />

          {v.mediaType === "TEXT" && (
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("Couleur de la carte")}>
              {themes.map((th) => (
                <button key={th} type="button" role="radio" aria-checked={v.textTheme === th} aria-label={t("Thème {name}", { name: th })} onClick={() => set("textTheme", th)} className={`text-cover-${th} h-12 w-12 rounded-2xl ring-offset-2 ring-offset-surface ${v.textTheme === th ? "ring-2 ring-ink" : ""}`} />
              ))}
            </div>
          )}

          {v.mediaType === "IMAGE" && (
            <div className="space-y-3">
              <p className="text-sm text-muted">{t("Ou choisis une illustration :")}</p>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {galleryCovers.map((c) => {
                  const url = galleryUrl(c);
                  return (
                    <button key={c} type="button" onClick={() => setV((p) => ({ ...p, mediaType: "IMAGE", mediaUrl: url, posterUrl: null }))} className={`relative aspect-[4/5] overflow-hidden rounded-xl ring-offset-2 ring-offset-surface ${v.mediaUrl === url ? "ring-2 ring-ink" : ""}`} aria-label={t("Choisir l'illustration {name}", { name: c })} aria-pressed={v.mediaUrl === url}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {v.mediaType === "VIDEO" && (
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="btn-secondary" onClick={() => videoRef.current?.click()} disabled={busy === "upload"}>
                {busy === "upload" ? <Loader2 size={16} className="animate-spin" /> : <Video size={16} />} {v.mediaUrl ? t("Changer de vidéo") : t("Importer ma vidéo")}
              </button>
              <p className="text-xs text-muted">{t("MP4 conseillé, {s} secondes et {mb} Mo maximum. Lue sans le son dans le feed.", { s: productConfig.limits.videoMaxSeconds, mb: Math.round(productConfig.limits.videoMaxBytes / 1024 / 1024) })}</p>
            </div>
          )}
          {busy === "upload" && progress !== null && (
            <div className="h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={t("Envoi de la vidéo")}>
              <span className="block h-full rounded-full bg-signature-x transition-[width]" style={{ width: `${progress}%` }} />
            </div>
          )}
          {err("mediaUrl")}
        </Section>}

        {show(4) && <Section n={4} title={t("Qui peut venir")}>
          <div>
            <span className="field-label" id="cap-label">{t("Places pour les invités")}</span>
            <div className="flex items-center gap-3" role="group" aria-labelledby="cap-label">
              <button type="button" className="btn-secondary !h-11 !w-11 !min-h-0 !p-0" onClick={() => set("capacity", Math.max(1, cap - 1))} aria-label={t("Une place de moins")} disabled={cap <= 1}><Minus size={18} /></button>
              <input id="capacity" type="number" inputMode="numeric" min={1} max={productConfig.limits.maxCapacity} className="input !w-20 text-center text-lg font-semibold" value={v.capacity} onChange={(e) => set("capacity", Number(e.target.value))} aria-invalid={!!errors.capacity} aria-label={t("Places pour les invités")} />
              <button type="button" className="btn-secondary !h-11 !w-11 !min-h-0 !p-0" onClick={() => set("capacity", Math.min(productConfig.limits.maxCapacity, cap + 1))} aria-label={t("Une place de plus")}><Plus size={18} /></button>
            </div>
            <p className="field-help">{t("Toi non compris. La capacité n'est jamais dépassée.")}</p>
            {err("capacity")}
          </div>
          <fieldset>
            <legend className="field-label">{t("Qui peut le voir ?")}</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {(
                [
                  { id: "feed", label: "Dans le fil", help: "Tout le monde peut le voir et demander une place.", on: v.visibility === "REQUEST" || v.visibility === "PUBLIC", pick: () => set("visibility", "REQUEST") },
                  { id: "invite", label: visibilityInfo.INVITE_ONLY.label, help: visibilityInfo.INVITE_ONLY.help, on: v.visibility === "INVITE_ONLY", pick: () => set("visibility", "INVITE_ONLY") },
                  { id: "link", label: visibilityInfo.PRIVATE.label, help: visibilityInfo.PRIVATE.help, on: v.visibility === "PRIVATE", pick: () => set("visibility", "PRIVATE") },
                ] as const
              )
                .filter((o) => (o.id === "feed" ? productConfig.enabledVisibilities.includes("REQUEST") : productConfig.enabledVisibilities.includes(o.id === "invite" ? "INVITE_ONLY" : "PRIVATE")))
                .map((o) => (
                  <label key={o.id} className={`cursor-pointer rounded-2xl border p-4 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${o.on ? "border-ink bg-surface-2/60" : "border-border bg-surface hover:border-ink/30"}`}>
                    <input type="radio" name="visibility" className="sr-only" checked={o.on} onChange={o.pick} />
                    <span className="font-semibold">{t(o.label)}</span>
                    <span className="mt-1 block text-sm text-muted">{t(o.help)}</span>
                  </label>
                ))}
            </div>
          </fieldset>
          {circleChoice && circleChoice.count > 0 && mode === "create" && !isPublished && (v.visibility === "REQUEST" || v.visibility === "PUBLIC") && (
            <fieldset>
              <legend className="field-label">{t("Qui le voit en premier ?")}</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {(
                  [
                    { key: "ALL", label: "Tout le monde", help: "Il apparaît tout de suite dans le fil." },
                    { key: "FIRST", label: "Mes gens d'abord", help: "Les gens que tu suis le voient pendant 2 h, puis il s'ouvre à tous." },
                    { key: "ONLY", label: "Seulement mes gens", help: "Le Moment reste entre vous." },
                  ] as const
                ).map((o) => {
                  const on = (v.circle ?? "ALL") === o.key;
                  return (
                    <label key={o.key} className={`cursor-pointer rounded-2xl border p-4 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${on ? "border-ink bg-surface-2/60" : "border-border bg-surface hover:border-ink/30"}`}>
                      <input type="radio" name="circle" className="sr-only" checked={on} onChange={() => setV((p) => ({ ...p, circle: o.key, circleGroupId: o.key === "ALL" ? null : p.circleGroupId ?? null }))} />
                      <span className="font-semibold">{t(o.label)}</span>
                      <span className="mt-1 block text-sm text-muted">{t(o.help)}</span>
                    </label>
                  );
                })}
              </div>
              {(v.circle === "FIRST" || v.circle === "ONLY") && circleChoice.groups.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={t("Pour quel groupe ?")}>
                  {[{ id: null as string | null, name: t("Tous mes gens"), count: circleChoice.count }, ...circleChoice.groups].map((g) => {
                    const on = (v.circleGroupId ?? null) === g.id;
                    return (
                      <button key={g.id ?? "all"} type="button" aria-pressed={on} onClick={() => setV((p) => ({ ...p, circleGroupId: g.id }))} className={`min-h-9 rounded-full border px-3 text-sm font-semibold ${on ? "border-ink bg-ink text-bg" : "border-border text-ink hover:border-ink/40"}`}>
                        {g.name} · {g.count}
                      </button>
                    );
                  })}
                </div>
              )}
              {err("circle")}
            </fieldset>
          )}
          {(v.visibility === "REQUEST" || v.visibility === "PUBLIC") && (
            <fieldset>
              <legend className="field-label">{t("Quand quelqu'un veut rejoindre")}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    { key: "REQUEST", label: "Je confirme chaque demande", help: "Recommandé si tu ne connais pas les personnes. Tu vois le profil, puis tu acceptes ou refuses." },
                    { key: "PUBLIC", label: "Inscription automatique", help: "La place est confirmée tout de suite, tant qu'il en reste." },
                  ] as const
                )
                  .filter((o) => o.key === "REQUEST" || (v.category !== "adult" && productConfig.enabledVisibilities.includes("PUBLIC")))
                  .map((o) => (
                    <label key={o.key} className={`cursor-pointer rounded-2xl border p-4 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${v.visibility === o.key ? "border-ink bg-surface-2/60" : "border-border bg-surface hover:border-ink/30"}`}>
                      <input type="radio" name="joinMode" className="sr-only" checked={v.visibility === o.key} onChange={() => set("visibility", o.key)} />
                      <span className="font-semibold">{t(o.label)}</span>
                      <span className="mt-1 block text-sm text-muted">{t(o.help)}</span>
                    </label>
                  ))}
              </div>
            </fieldset>
          )}
        </Section>}

        {show(4) && <section className="card overflow-hidden">
          <button type="button" className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left sm:px-6" aria-expanded={advanced} aria-controls="advanced" onClick={() => setAdvanced((a) => !a)}>
            <span>
              <span className="font-display text-xl">{t("Plus d'options")}</span>
              <span className="block text-sm text-muted">{t("Heure de fin, adresse exacte, participants visibles, tags d'ambiance")}</span>
            </span>
            <ChevronDown size={20} className={`shrink-0 transition-transform ${advanced ? "rotate-180" : ""}`} aria-hidden />
          </button>
          <div id="advanced" hidden={!advanced} className="space-y-5 border-t border-border px-5 pb-6 pt-5 sm:px-6">
            <div className="sm:max-w-xs">
              <label htmlFor="endsAt" className="field-label">{t("Fin")} <span className="font-normal text-muted">{t("(facultatif)")}</span></label>
              <input id="endsAt" type="datetime-local" className="input" value={v.endsAtLocal} onChange={(e) => set("endsAtLocal", e.target.value)} aria-invalid={!!errors.endsAtLocal} />
              {err("endsAtLocal")}
            </div>
            <div>
              <label htmlFor="address" className="field-label">{t("Adresse exacte")} <span className="font-normal text-muted">{t("(facultatif)")}</span></label>
              <input id="address" className="input" value={v.address ?? ""} onChange={(e) => set("address", e.target.value)} placeholder={t("Rue, numéro, étage…")} />
              {hasAddress && (
                <label className="mt-3 flex items-start gap-3 text-sm">
                  <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[var(--color-accent)]" checked={v.addressMembersOnly} onChange={(e) => set("addressMembersOnly", e.target.checked)} />
                  <span>
                    <strong>{t("Ne révéler l'adresse qu'aux participants confirmés")}</strong>
                    <span className="block text-muted">{t("Recommandé pour un lieu privé. Les autres voient seulement la zone et le nom du lieu, y compris dans les liens partagés.")}</span>
                  </span>
                </label>
              )}
              {err("address")}
            </div>
            {(canBlackOnly || v.blackOnly) && (
              <label className="flex items-start gap-3 text-sm">
                <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[var(--color-accent)]" checked={!!v.blackOnly} onChange={(e) => set("blackOnly", e.target.checked)} />
                <span>{t("Réservé aux membres Black")} <span className="block text-muted">{t("Seuls les membres Upclose Black peuvent demander une place.")}</span></span>
              </label>
            )}
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[var(--color-accent)]" checked={v.showAttendees} onChange={(e) => set("showAttendees", e.target.checked)} />
              <span>{t("Afficher les participants confirmés")} <span className="block text-muted">{t("Chacun peut aussi choisir de ne pas apparaître.")}</span></span>
            </label>
            <div>
              <label htmlFor="tags" className="field-label">{t("Tags d'ambiance")} <span className="font-normal text-muted">{t("(6 max.)")}</span></label>
              <div className="flex flex-wrap gap-1.5">
                {v.vibeTags.map((tag) => (
                  <button key={tag} type="button" onClick={() => set("vibeTags", v.vibeTags.filter((x) => x !== tag))} className="pill bg-lilac text-night" aria-label={t("Retirer le tag {tag}", { tag })}>
                    #{t(tag)} <X size={12} />
                  </button>
                ))}
              </div>
              <input
                id="tags"
                className="input mt-2"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addTag(tagInput);
                  }
                }}
                placeholder={t("Écris un tag puis Entrée")}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {vibeSuggestions.filter((s) => !v.vibeTags.includes(s)).slice(0, 8).map((s) => (
                  <button key={s} type="button" className="chip !min-h-8 text-xs" onClick={() => addTag(t(s))}>+ {t(s)}</button>
                ))}
              </div>
            </div>
          </div>
        </section>}

        <div className="form-actions sticky bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-10 flex gap-2 rounded-3xl border border-border bg-surface/95 p-2.5 shadow-[var(--shadow-lift)] backdrop-blur lg:bottom-4">
          <button type="button" className="btn-secondary !w-12 !min-w-12 !px-0 lg:hidden" onClick={() => setShowPreview(true)} aria-haspopup="dialog" aria-label={t("Aperçu")} title={t("Aperçu")}>
            <Eye size={18} />
          </button>
          {stepper && step > 1 && (
            <button type="button" className="btn-secondary !px-4" onClick={() => goStep(step - 1)}>
              <ArrowLeft size={16} aria-hidden /> <span className="sr-only sm:not-sr-only">{t("Retour")}</span>
            </button>
          )}
          {stepper && step < 4 ? (
            <button type="button" className="btn-primary min-w-0 flex-1" onClick={() => goStep(step + 1)}>
              {t("Suivant")} <ArrowRight size={16} aria-hidden />
            </button>
          ) : null}
          {!isPublished && (!stepper || step === 4) && (
            <button type="button" className="btn-secondary !px-4" disabled={!!busy} onClick={() => submit(false)}>
              {busy === "draft" && <Loader2 size={16} className="animate-spin" />} {t("Brouillon")}
            </button>
          )}
          <button type="submit" className={`btn-primary min-w-0 flex-1 whitespace-nowrap ${stepper && step < 4 ? "hidden" : ""}`} disabled={!!busy}>
            {busy === "publish" ? <Loader2 size={16} className="animate-spin" /> : invitee && inviteOn && !isPublished ? <Send size={16} /> : null}
            {isPublished ? t("Enregistrer") : invitee && inviteOn ? t("Publier et inviter") : <><span className="sm:hidden">{t("Publier")}</span><span className="hidden sm:inline">{t("Publier le Moment")}</span></>}
          </button>
        </div>
      </form>

      <aside className="hidden lg:block">
        <div className="sticky top-8 space-y-3">
          <p className="eyebrow">{t("Aperçu dans le feed")}</p>
          <div className="pointer-events-none max-w-sm" aria-hidden inert>
            <MomentCard moment={preview} autoplay={false} />
          </div>
          <PreviewChecks v={v} />
        </div>
      </aside>

      <dialog
        ref={dialogRef}
        onClose={() => setShowPreview(false)}
        onClick={(e) => e.target === dialogRef.current && setShowPreview(false)}
        className="m-auto max-h-[92dvh] w-[min(92vw,24rem)] overflow-y-auto rounded-[2rem] bg-transparent p-0 backdrop:bg-black/70"
        aria-label={t("Aperçu dans le feed")}
      >
        {showPreview && (
          <div className="space-y-3">
            <div className="pointer-events-none" inert>
              <MomentCard moment={preview} autoplay={false} />
            </div>
            <PreviewChecks v={v} />
            <button type="button" className="btn-ink w-full" onClick={() => setShowPreview(false)} autoFocus>{t("Fermer l'aperçu")}</button>
          </div>
        )}
      </dialog>
    </div>
  );
}

/** Ce qui manque encore avant de publier, en clair. */
function PreviewChecks({ v }: { v: MomentFormValues }) {
  const t = useT();
  const items = [
    { ok: isMeaningfulTitle(v.title), label: t("Un vrai titre") },
    { ok: !!(v.placeName.trim() || v.area.trim()), label: t("Un lieu ou un quartier") },
    { ok: !!v.startsAtLocal && new Date(safeIso(v.startsAtLocal, v.timezone)).getTime() > Date.now(), label: t("Une date à venir") },
    { ok: v.city.trim().length >= 2, label: t("Une ville") },
    { ok: v.mediaType === "TEXT" || !!v.mediaUrl, label: t("Un visuel") },
  ];
  return (
    <ul className="card space-y-1.5 p-4 text-sm" aria-label={t("Prêt à publier ?")}>
      {items.map((i) => (
        <li key={i.label} className={`flex items-center gap-2 ${i.ok ? "text-ink-2" : "text-muted"}`}>
          <span className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${i.ok ? "bg-success-soft text-success" : "bg-surface-2 text-muted"}`} aria-hidden>{i.ok ? "✓" : "·"}</span>
          {i.label}
          <span className="sr-only">{i.ok ? t("fait") : t("à compléter")}</span>
        </li>
      ))}
    </ul>
  );
}

/** Heure saisie, lue dans le fuseau du Moment (et non celui de l'appareil ou du serveur). */
function safeIso(local: string, timeZone: string) {
  try {
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(local)) return zonedLocalToUtc(local.slice(0, 16), timeZone).toISOString();
  } catch {}
  // Pas encore de date : une heure ronde, identique côté serveur et navigateur.
  const d = new Date();
  d.setUTCMinutes(0, 0, 0);
  return d.toISOString();
}


function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="card space-y-5 p-5 sm:p-6" aria-labelledby={`s${n}`}>
      <h2 id={`s${n}`} className="flex items-center gap-3 font-display text-xl">
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-coral font-display text-base text-night">{n}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}
