"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { visibleCategories } from "@/config/product";
import { api } from "@/lib/client";
import { useT } from "./I18nProvider";

const icons: Record<string, string> = {
  dinner: "🍽️", drinks: "🍸", sunset: "🌅", coffee: "☕", brunch: "🥐", gallery: "🖼️", walk: "🚶", sport: "🎾",
  party: "🪩", boat: "⛵", culture: "🎶", travel: "🧳", networking: "🤝", date: "💬", adult: "🔥", other: "✨",
};

/** Choix des types de Moments qui plaisent : le feed et les dispos n'affichent que ceux-là. */
export function TastePicker({ initial, showAdult, next, compact = false }: { initial: string[]; showAdult: boolean; next?: string; compact?: boolean }) {
  const t = useT();
  const router = useRouter();
  const options = visibleCategories(showAdult).filter((c) => c.id !== "adult");
  const [picked, setPicked] = useState<string[]>(initial.filter((c) => options.some((o) => o.id === c)));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const all = picked.length === options.length;

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  async function save() {
    setBusy(true);
    setMsg(null);
    const res = await api("/api/me/gouts", { method: "PUT", body: { categories: picked } });
    setBusy(false);
    if (!res.ok) return setMsg({ ok: false, text: res.error.message });
    if (next) {
      router.push(next);
      return;
    }
    setMsg({ ok: true, text: t("C'est noté : ton feed suit tes goûts.") });
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">{picked.length ? (picked.length === 1 ? t("1 choisi") : t("{n} choisis", { n: picked.length })) : t("Choisis au moins un type")}</p>
        <button type="button" className="text-sm font-semibold text-accent" onClick={() => setPicked(all ? [] : options.map((o) => o.id))}>
          {all ? t("Tout retirer") : t("Tout m'intéresse")}
        </button>
      </div>
      <ul className={`grid gap-2 ${compact ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2"}`}>
        {options.map((c) => {
          const on = picked.includes(c.id);
          return (
            <li key={c.id}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => toggle(c.id)}
                className={`flex min-h-14 w-full items-center gap-2.5 rounded-2xl border px-3.5 text-left text-sm font-semibold transition active:scale-[.98] ${
                  on ? "border-transparent bg-signature text-white shadow-md" : "border-border bg-surface text-ink-2 hover:border-ink/30"
                }`}
              >
                <span aria-hidden className="text-xl">{icons[c.id] ?? "✨"}</span>
                <span className="flex-1">{t(c.label)}</span>
                {on && <Check size={16} aria-hidden />}
              </button>
            </li>
          );
        })}
      </ul>
      {msg && <p className={msg.ok ? "text-sm text-success" : "field-error"}>{msg.text}</p>}
      <div className={next ? "sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 -mx-1 rounded-full bg-bg/80 p-1 backdrop-blur lg:bottom-4" : ""}>
        <button type="button" className="btn-primary min-h-12 w-full" onClick={save} disabled={busy || picked.length === 0}>
          {busy && <Loader2 size={16} className="animate-spin" />} {next ? t("Continuer") : t("Enregistrer mes goûts")}
        </button>
      </div>
    </div>
  );
}
