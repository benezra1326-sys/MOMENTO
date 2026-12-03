"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Clock, AtSign as Instagram, Loader2, LogOut, ShieldCheck, Ticket } from "lucide-react";
import { api } from "@/lib/client";
import { useT } from "./I18nProvider";

type State = {
  status: string;
  appliedAt: string | null;
  note: string;
  sponsor: string;
  instagram: string;
  hasPhoto: boolean;
  certified: boolean;
  certificationPending: boolean;
  name: string;
  city: string;
};

/** Liste d'attente : vérification vidéo + Instagram, ou code d'invitation. */
export function WaitlistView({ initial }: { initial: State }) {
  const t = useT();
  const router = useRouter();
  const [s, setS] = useState(initial);
  const [instagram, setInstagram] = useState(initial.instagram);
  const [note, setNote] = useState(initial.note);
  const [sponsor, setSponsor] = useState(initial.sponsor);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const videoDone = s.certified || s.certificationPending;

  async function apply() {
    setBusy("apply");
    setError(null);
    const res = await api<{ member: boolean; instagram?: string }>("/api/me/attente", { body: { instagram, note, sponsor } });
    setBusy(null);
    if (!res.ok) return setError(res.error.details?.instagram ?? res.error.message);
    if (res.data.member) return router.replace("/");
    setS((p) => ({ ...p, appliedAt: new Date().toISOString(), instagram: res.data.instagram ?? instagram, note, sponsor }));
  }

  async function redeem() {
    setBusy("code");
    setCodeError(null);
    const res = await api("/api/me/attente/code", { body: { code } });
    setBusy(null);
    if (!res.ok) return setCodeError(res.error.message);
    router.replace("/?bienvenue=1");
    router.refresh();
  }

  async function logout() {
    await api("/api/auth/logout", { body: {} });
    router.push("/");
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <header className="space-y-2">
        <p className="text-sm font-semibold uppercase tracking-wide text-accent">{t("Liste d'attente")}</p>
        <h1 className="font-display text-3xl sm:text-4xl">
          {s.status === "DECLINED" ? t("Pas pour le moment") : s.appliedAt ? t("Ta demande est envoyée") : t("Upclose s'ouvre petit à petit")}
        </h1>
        <p className="text-ink-2">
          {s.status === "DECLINED"
            ? t("On ouvre Upclose doucement, ville par ville. Ta demande n'a pas été retenue cette fois. Une invitation d'un membre t'ouvre l'accès à tout moment.")
            : s.appliedAt
              ? t("On regarde chaque demande à la main et on te répond vite. Une invitation d'un membre t'ouvre l'accès tout de suite.")
              : t("Upclose est sur invitation pour garder la confiance : des gens vrais, vérifiés, qui viennent vraiment. Ce n'est pas une question de nombre d'abonnés.")}
        </p>
      </header>

      {s.status !== "DECLINED" && !s.appliedAt && (
        <section className="card space-y-5 p-5 sm:p-6">
          <h2 className="font-display text-xl">{t("Ta demande d'entrée")}</h2>

          <div className="flex items-start gap-3">
            <span className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${videoDone ? "bg-success/15 text-success" : "bg-accent/15 text-accent"}`}>
              {videoDone ? <Check size={16} aria-hidden /> : <ShieldCheck size={16} aria-hidden />}
            </span>
            <div className="min-w-0 flex-1 space-y-2">
              <p className="font-semibold">{t("1. Ta photo et une courte vidéo")}</p>
              <p className="text-sm text-muted">
                {s.certified ? t("Profil vérifié.") : s.certificationPending ? t("Vidéo reçue, on la vérifie.") : t("Une vraie photo de toi, puis une vidéo de ton visage de moins d'une minute.")}
              </p>
              {!videoDone && <Link href="/moi/certification?retour=/attente" className="btn-secondary">{t("Vérifier mon profil")}</Link>}
            </div>
          </div>

          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent"><Instagram size={16} aria-hidden /></span>
            <div className="min-w-0 flex-1 space-y-2">
              <label htmlFor="instagram" className="font-semibold">{t("2. Ton Instagram")}</label>
              <p className="text-sm text-muted">{t("Pour voir que tu es une vraie personne. Ton compte peut rester privé.")}</p>
              <input id="instagram" className="input" placeholder="@prenom.nom" autoCapitalize="none" autoComplete="off" value={instagram} onChange={(e) => setInstagram(e.target.value)} />
            </div>
          </div>

          <div className="space-y-2 pl-11">
            <label htmlFor="note" className="font-semibold">{t("3. Ce que tu aimerais vivre")} <span className="font-normal text-muted">{t("(facultatif)")}</span></label>
            <textarea id="note" className="input min-h-20" maxLength={300} placeholder={t("Un padel le dimanche, des dîners entre gens curieux…")} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>

          <div className="space-y-2 pl-11">
            <label htmlFor="sponsor" className="font-semibold">{t("4. Un membre te connaît ?")} <span className="font-normal text-muted">{t("(facultatif)")}</span></label>
            <p className="text-sm text-muted">{t("Son pseudo Upclose : ça aide à valider ta demande.")}</p>
            <input id="sponsor" className="input" placeholder="@pseudo" autoCapitalize="none" autoComplete="off" value={sponsor} onChange={(e) => setSponsor(e.target.value)} />
          </div>

          {error && <p role="alert" className="field-error">{error}</p>}
          <button type="button" className="btn-primary w-full !min-h-12" disabled={busy !== null || !videoDone || !instagram.trim()} onClick={apply}>
            {busy === "apply" && <Loader2 size={16} className="animate-spin" />} {t("Envoyer ma demande")}
          </button>
          {!videoDone && <p className="text-center text-xs text-muted">{t("Commence par la vérification vidéo, puis reviens ici.")}</p>}
        </section>
      )}

      {s.appliedAt && s.status !== "DECLINED" && (
        <section className="card flex items-start gap-3 p-5">
          <Clock size={20} className="mt-0.5 shrink-0 text-accent" aria-hidden />
          <div className="space-y-1 text-sm">
            <p className="font-semibold">{t("En cours d'examen")}</p>
            <p className="text-muted">{t("Instagram : @{handle}", { handle: s.instagram })}{s.certified ? ` · ${t("profil vérifié")}` : s.certificationPending ? ` · ${t("vidéo en vérification")}` : ""}</p>
          </div>
        </section>
      )}

      <section className="card space-y-3 p-5 sm:p-6">
        <h2 className="flex items-center gap-2 font-display text-xl"><Ticket size={20} className="text-accent" aria-hidden /> {t("Tu as une invitation ?")}</h2>
        <p className="text-sm text-muted">{t("Colle le lien ou le code reçu d'un membre : tu entres tout de suite.")}</p>
        <div className="flex gap-2">
          <input className="input flex-1 uppercase" placeholder="K7M2QX9P" autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} aria-label={t("Code d'invitation")} />
          <button type="button" className="btn-primary" disabled={busy !== null || code.trim().length < 6} onClick={redeem}>
            {busy === "code" ? <Loader2 size={16} className="animate-spin" /> : t("Entrer")}
          </button>
        </div>
        {codeError && <p role="alert" className="field-error">{codeError}</p>}
      </section>

      <button type="button" className="mx-auto flex items-center gap-2 text-sm text-muted hover:text-ink" onClick={logout}>
        <LogOut size={14} aria-hidden /> {t("Se déconnecter")}
      </button>
    </div>
  );
}
