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
