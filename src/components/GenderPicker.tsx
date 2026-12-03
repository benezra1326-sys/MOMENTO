"use client";

import { defaultGrammar, type Gender } from "@/lib/i18n/accord";
import { useT } from "./I18nProvider";

const genders: { id: Gender; label: string }[] = [
  { id: "woman", label: "Femme" },
  { id: "man", label: "Homme" },
  { id: "nonbinary", label: "Non-binaire" },
  { id: "other", label: "Autre" },
  { id: "undisclosed", label: "Je préfère ne pas dire" },
];

const grammars = [
  { id: "f", label: "Au féminin", example: "prête" },
  { id: "m", label: "Au masculin", example: "prêt" },
  { id: "n", label: "Neutre", example: "prêt(e)" },
] as const;

export type GenderValue = { gender: Gender | null; genderLabel: string | null; grammar?: string | null };

/**
 * Genre (facultatif, jamais affiché sur le profil) et, sur le profil, la façon d'accorder les textes.
 * Choisir un genre propose l'accord qui va avec ; la personne peut le changer.
 */
export function GenderPicker({ value, onChange, withGrammar = false }: { value: GenderValue; onChange: (v: GenderValue) => void; withGrammar?: boolean }) {
  const t = useT();
  const grammar = value.grammar === "f" || value.grammar === "m" ? value.grammar : "n";
  return (
    <div className="space-y-3">
      <fieldset>
        <legend className="field-label">{t("Genre (facultatif)")}</legend>
        <div className="flex flex-wrap gap-2">
          {genders.map((g) => (
            <button
              key={g.id}
              type="button"
              aria-pressed={value.gender === g.id}
              className={`chip ${value.gender === g.id ? "chip-active" : ""}`}
              onClick={() => {
                const next = value.gender === g.id ? null : g.id;
                onChange({ ...value, gender: next, genderLabel: next === "other" ? value.genderLabel : null, ...(withGrammar ? { grammar: defaultGrammar(next) } : {}) });
              }}
            >
              {t(g.label)}
            </button>
          ))}
        </div>
        {value.gender === "other" && (
          <input
            className="input mt-2"
            maxLength={40}
            value={value.genderLabel ?? ""}
            onChange={(e) => onChange({ ...value, genderLabel: e.target.value })}
            placeholder={t("Comment te décris-tu ? (facultatif)")}
            aria-label={t("Comment te décris-tu ? (facultatif)")}
          />
        )}
      </fieldset>
      {withGrammar && (
        <fieldset>
          <legend className="field-label">{t("Comment on t'écrit ?")}</legend>
          <div className="flex flex-wrap gap-2">
            {grammars.map((g) => (
              <button key={g.id} type="button" aria-pressed={grammar === g.id} className={`chip ${grammar === g.id ? "chip-active" : ""}`} onClick={() => onChange({ ...value, grammar: g.id })}>
                {t(g.label)} <span className="text-muted">· {g.example}</span>
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <p className="field-help">{t("Jamais affiché sur ton profil. Ça sert seulement à accorder les textes d'Upclose pour toi.")}</p>
    </div>
  );
}
