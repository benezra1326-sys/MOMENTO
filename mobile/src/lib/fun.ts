/** Petits repères visuels partagés par les écrans de création (Moment et dispo). */
export const categoryEmoji: Record<string, string> = {
  dinner: "🍝", drinks: "🍹", sunset: "🌅", coffee: "☕", brunch: "🥞", gallery: "🖼️", walk: "🚶", sport: "🎾",
  party: "🪩", boat: "⛵", culture: "🎶", travel: "✈️", networking: "🤝", date: "🥂", adult: "🌙", other: "🎲",
};

export const slotEmoji: Record<string, string> = { morning: "🌤️", lunch: "🥗", afternoon: "☀️", evening: "🌙", day: "🗓️" };

/** Idées de titres : un appui remplit le titre, qu'on peut ensuite modifier. */
export const titleIdeas: Record<string, string[]> = {
  dinner: ["Dîner entre nouvelles têtes", "Tapas et bonne humeur", "Resto italien à plusieurs"],
  drinks: ["Apéro en terrasse", "Afterwork détendu", "Un verre pour se rencontrer"],
  sunset: ["Coucher de soleil sur la plage", "Sunset et un verre", "Golden hour entre nous"],
  coffee: ["Café et papotage", "Café de travail au calme", "Pause café sympa"],
  brunch: ["Brunch du dimanche", "Brunch et jeux", "Grand brunch partagé"],
  gallery: ["Expo puis un verre", "Balade en galerie", "Vernissage à plusieurs"],
  walk: ["Balade au bord de l'eau", "Rando facile", "Promenade et glace"],
  sport: ["Padel, il manque des joueurs", "Footing tranquille", "Yoga sur la plage"],
  party: ["Soirée dansante", "On sort ce soir", "Rooftop et musique"],
  boat: ["Sortie en bateau", "Coucher de soleil en mer", "Paddle et baignade"],
  culture: ["Concert à plusieurs", "Ciné puis un verre", "Soirée jazz"],
  travel: ["Escapade d'une journée", "Week-end à plusieurs", "Road trip côte"],
  networking: ["Café entre entrepreneurs", "Afterwork pro", "Échanges entre créatifs"],
  date: ["Un verre en tête-à-tête", "Dîner à deux", "Balade et café à deux"],
  adult: ["Soirée club", "Nuit en ville", "Soirée privée"],
  other: ["Jeux de société", "Atelier cuisine", "Karaoké entre amis"],
};

/** Encore des idées, pour suggérer des Moments pendant qu'on tape le titre. */
const moreIdeas: Record<string, string[]> = {
  dinner: ["Dîner à la maison", "Sushi entre amis", "Dîner sur la plage"],
  drinks: ["Un verre à la maison", "Cocktails sur un rooftop", "Vin et fromage"],
  sunset: ["Pique-nique au coucher du soleil"],
  coffee: ["Café croissant du matin"],
  brunch: ["Brunch healthy"],
  walk: ["Balade dans la vieille ville", "Marché du samedi"],
  sport: ["Tennis en double", "Vélo le long de la côte", "Beach-volley"],
  party: ["Soirée à la maison", "Karaoké géant"],
  culture: ["Théâtre puis un verre", "Stand-up comedy"],
  date: ["Premier date autour d'un verre", "Dîner en tête-à-tête"],
  other: ["Cours de salsa", "Quiz au bar", "Atelier poterie"],
};

/** Mots-clés qui pointent vers une envie, même s'ils ne sont pas dans le titre. */
const ideaKeywords: Record<string, string> = {
  dinner: "diner resto restaurant manger tapas pizza", drinks: "verre apero boire cocktail biere vin bar",
  sunset: "coucher soleil plage", coffee: "cafe the", brunch: "brunch dimanche", gallery: "expo musee galerie art",
  walk: "balade marche promenade rando", sport: "sport padel tennis foot running yoga velo",
  party: "fete soiree danse club musique", boat: "bateau mer voile paddle", culture: "concert cine theatre jazz",
  travel: "voyage escapade week-end road", networking: "pro business entrepreneur", date: "date rencard deux",
  adult: "nuit", other: "jeux atelier",
};

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Suggestions de Moments pendant qu'on tape le titre : d'abord l'envie choisie, puis les autres.
 * Un appui remplit le titre (et l'envie qui va avec).
 */
export function momentSuggestions(typed: string, category: string, max = 4): { title: string; category: string }[] {
  const words = fold(typed).split(/[^a-z0-9]+/).filter((w) => w.length >= 2);
  const all = Object.keys(titleIdeas).filter((c) => c !== "adult" || category === "adult").flatMap((c) => [...titleIdeas[c], ...(moreIdeas[c] ?? [])].map((title) => ({ title, category: c })));
  if (!words.length) return all.filter((i) => i.category === category).slice(0, max);
  const hits = all.filter((i) => {
    const hay = `${fold(i.title)} ${ideaKeywords[i.category] ?? ""}`;
    return fold(i.title) !== fold(typed.trim()) && words.every((w) => hay.includes(w));
  });
  return [...hits.filter((i) => i.category === category), ...hits.filter((i) => i.category !== category)].slice(0, max);
}
