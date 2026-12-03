"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Loader2, PenLine } from "lucide-react";
import { api } from "@/lib/client";
import { useT } from "./I18nProvider";

type Draft = {
  kind: "moment" | "availability";
  title: string;
  description: string;
  category: string;
  city: string;
  area: string;
  placeName?: string;
  date: string | null;
  time: string | null;
  slot: string | null;
  capacity: number | null;
  vibeTags: string[];
  note: string;
  engine: "claude" | "rules";
};

const examples = [
  { label: "Apéro samedi 19 h", text: "Apéro sunset samedi vers 19 h à Puerto Banús, 4 personnes" },
  { label: "Padel dimanche", text: "Padel dimanche matin, il me manque 2 joueurs" },
];

/** Assistant de création : une phrase devient un brouillon de Moment, qu'on ajuste avant de publier. */
export function MomentAssist() {
  const t = useT();
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [premiumNeeded, setPremiumNeeded] = useState(false);

  async function prepare(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await api<Draft>("/api/ai/draft", { body: { text, kind: "moment" } });
    if (!res.ok) {
      setBusy(false);
      setPremiumNeeded(res.error.code === "PREMIUM_REQUIRED");
      return setError(res.error.message);
    }
    const d = res.data;
    const p = new URLSearchParams();
    {
      if (d.title) p.set("titre", d.title);
      if (d.description) p.set("description", d.description);
      if (d.category) p.set("cat", d.category);
      if (d.city) p.set("ville", d.city);
      if (d.area) p.set("quartier", d.area);
      if (d.placeName) p.set("lieu", d.placeName);
      if (d.date) p.set("date", d.date);
      if (d.time) p.set("heure", d.time);
      if (d.capacity) p.set("places", String(d.capacity));
      if (d.vibeTags.length) p.set("vibes", d.vibeTags.join(","));
      router.replace(`/moments/nouveau?${p}`);
      setBusy(false);
    }
  }

  return (
    <details className="group mx-auto mb-6 max-w-2xl rounded-[1.75rem] border-2 border-dashed border-border">
      <summary className="flex cursor-pointer list-none items-center gap-2 p-4 font-semibold sm:px-6 [&::-webkit-details-marker]:hidden">
        <PenLine size={18} className="text-coral" aria-hidden /> {t("Dis-le en une phrase, je remplis pour toi")}
        <ArrowRight size={16} className="ml-auto text-muted transition-transform group-open:rotate-90" aria-hidden />
      </summary>
      <form onSubmit={prepare} className="space-y-3 px-4 pb-5 sm:px-6">
        <label htmlFor="ai-text" className="sr-only">{t("Dis-le en une phrase, je remplis pour toi")}</label>
        <textarea
          id="ai-text"
          className="input min-h-24"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={600}
          placeholder={t(examples[0].text)}
        />
        <div className="flex flex-wrap gap-2">
          {examples.map((x) => (
            <button key={x.label} type="button" className="chip" onClick={() => setText(t(x.text))}>{t(x.label)}</button>
          ))}
        </div>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error} {premiumNeeded && <Link href="/premium?retour=%2Fcreer" className="font-semibold underline">{t("Voir Upclose+")}</Link>}
          </p>
        )}
        <button type="submit" className="btn-primary w-full sm:w-auto" disabled={busy || text.trim().length < 4}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />} {t("Préparer mon brouillon")}
        </button>
      </form>
    </details>
  );
}
