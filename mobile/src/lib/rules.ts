/**
 * Mêmes règles que le site (src/lib/validation.ts) : un titre doit vouloir dire quelque chose,
 * au moins 3 lettres différentes et une voyelle. Refuse « MMM », « aaa », « ... ».
 */
export function isMeaningfulTitle(raw: string): boolean {
  const letters = raw.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().match(/\p{L}/gu) ?? [];
  return letters.length >= 3 && new Set(letters).size >= 3 && letters.some((c) => "aeiouy".includes(c));
}

export const TITLE_HELP = "Donne un vrai titre, par exemple « Apéro au coucher du soleil ».";
