"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Moon, Sun } from "lucide-react";
import { useT } from "./I18nProvider";

/** Choix sombre / clair, gardé dans un cookie (un an). Le thème Black reste prioritaire pour ses membres. */
export function LightToggle({ light: initial }: { light: boolean }) {
  const t = useT();
  const router = useRouter();
  const [light, setLight] = useState(initial);
  const choose = (v: boolean) => {
    setLight(v);
    document.cookie = `upclose_theme=${v ? "clair" : "sombre"}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.dataset.theme = v ? "light" : "";
    router.refresh();
  };
  return (
    <div className="card flex items-center justify-between gap-3 p-4">
      <span className="font-semibold">{t("Apparence")}</span>
      <div className="flex gap-1.5" role="radiogroup" aria-label={t("Apparence")}>
        <button type="button" role="radio" aria-checked={!light} onClick={() => choose(false)} className={`chip !min-h-9 text-sm ${!light ? "chip-active" : ""}`}>
          <Moon size={15} aria-hidden /> {t("Sombre")}
        </button>
        <button type="button" role="radio" aria-checked={light} onClick={() => choose(true)} className={`chip !min-h-9 text-sm ${light ? "chip-active" : ""}`}>
          <Sun size={15} aria-hidden /> {t("Clair")}
        </button>
      </div>
    </div>
  );
}
