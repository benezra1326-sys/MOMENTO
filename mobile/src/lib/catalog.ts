/** Listes partagées avec le site (src/config/product.ts). */
export const categories = [
  { id: "dinner", label: "Dîner" },
  { id: "drinks", label: "Apéro & verres" },
  { id: "sunset", label: "Sunset" },
  { id: "coffee", label: "Café" },
  { id: "brunch", label: "Brunch" },
  { id: "gallery", label: "Galerie & expo" },
  { id: "walk", label: "Balade" },
  { id: "sport", label: "Sport" },
  { id: "party", label: "Soirée" },
  { id: "boat", label: "Bateau" },
  { id: "culture", label: "Concert & culture" },
  { id: "travel", label: "Voyage & escapade" },
  { id: "networking", label: "Networking" },
  { id: "date", label: "Tête-à-tête" },
  { id: "adult", label: "Club & nuit" },
  { id: "other", label: "Autre" },
] as const;

export const ADULT_CATEGORY = "adult";

export function visibleCategories(showAdult: boolean) {
  return categories.filter((c) => showAdult || c.id !== ADULT_CATEGORY);
}

export function categoryLabel(id: string) {
  return categories.find((c) => c.id === id)?.label ?? "Autre";
}

export const slots = [
  { id: "morning", label: "Matin", start: "09:00", end: "12:00" },
  { id: "lunch", label: "Midi", start: "12:00", end: "15:00" },
  { id: "afternoon", label: "Après-midi", start: "15:00", end: "19:00" },
  { id: "evening", label: "Soir", start: "19:00", end: "23:30" },
  { id: "day", label: "Toute la journée", start: "09:00", end: "23:30" },
] as const;

export const whenFilters = [
  { id: "now", label: "Maintenant" },
  { id: "tonight", label: "Ce soir" },
  { id: "tomorrow", label: "Demain" },
  { id: "weekend", label: "Ce week-end" },
  { id: "later", label: "Plus tard" },
] as const;

export const visibilities = [
  { id: "REQUEST", label: "Sur demande", help: "Tu choisis qui vient." },
  { id: "PUBLIC", label: "Ouvert", help: "On rejoint directement." },
  { id: "INVITE_ONLY", label: "Sur invitation", help: "Seulement les personnes invitées." },
] as const;

export const positiveTags = [
  { id: "sympa", label: "Sympathique", icon: "😊" },
  { id: "ponctuel", label: "Ponctuel(le)", icon: "⏰" },
  { id: "ambiance", label: "Super ambiance", icon: "✨" },
  { id: "respect", label: "Respectueux(se)", icon: "🤝" },
  { id: "drole", label: "Drôle", icon: "😂" },
  { id: "ecoute", label: "À l'écoute", icon: "👂" },
  { id: "bienveillant", label: "Bienveillant(e)", icon: "💛" },
  { id: "organise", label: "Bien organisé", icon: "📋", hostOnly: true },
  { id: "accueil", label: "Accueil au top", icon: "🏡", hostOnly: true },
  { id: "lieu", label: "Lieu bien choisi", icon: "📍", hostOnly: true },
] as const;
