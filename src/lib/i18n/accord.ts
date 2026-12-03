/**
 * Accord des textes selon la personne.
 * Les textes s'écrivent au neutre avec des parenthèses : « prêt(e) », « Ponctuel(le) », « Respectueux(se) », « Nouveau(elle) ».
 * Au féminin, on garde la terminaison ; au masculin, on la retire ; au neutre (ou sans choix), le texte reste tel quel.
 */
export type Grammar = "f" | "m" | "n";

export const GENDERS = ["woman", "man", "nonbinary", "other", "undisclosed"] as const;
export type Gender = (typeof GENDERS)[number];

export function grammarOf(v: unknown): Grammar {
  return v === "f" || v === "m" ? v : "n";
}

/** Accord proposé par défaut pour un genre : Femme → féminin, Homme → masculin, sinon neutre. */
export function defaultGrammar(gender: string | null | undefined): Grammar {
  return gender === "woman" ? "f" : gender === "man" ? "m" : "n";
}

export function accord(s: string, g?: string | null): string {
  if (g === "f") return s.replace(/eux\(se\)/g, "euse").replace(/eau\(elle\)/g, "elle").replace(/\((e|le|se)\)/g, "$1");
  if (g === "m") return s.replace(/\((?:e|le|se|elle)\)/g, "");
  return s;
}
