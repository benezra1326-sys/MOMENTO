/** Exemple de quartier affiché dans les champs « Quartier », adapté à la ville choisie. */
const examples: Record<string, string> = {
  marbella: "Puerto Banús",
  malaga: "Soho",
  estepona: "Casco Antiguo",
  fuengirola: "Los Boliches",
  benalmadena: "Puerto Marina",
  madrid: "Malasaña",
  barcelona: "El Born",
  paris: "Le Marais",
  "tel aviv": "Florentin",
};

export function areaExample(city: string | null | undefined): string {
  const key = (city ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  return examples[key] ?? "Centre-ville";
}
