/** Offres payantes : Upclose+ et Upclose Black. Ce qui est gratuit le reste pour tout le monde. */
export type PlanId = "plus" | "black";
export type Interval = "month" | "year";
export type Tier = "free" | PlanId;

/** Prix : voir src/lib/pricing.ts (grille par zone, monnaie locale). Ici, seulement ce que chaque offre donne. */
export const plans: Record<PlanId, { name: string; boostsPerMonth: number }> = {
  plus: { name: "Upclose+", boostsPerMonth: 4 },
  black: { name: "Upclose Black", boostsPerMonth: 30 },
};

/** « Sans limite » pour les dispos : un plafond technique très haut, jamais affiché. */
const NO_LIMIT_DISPOS = 99;

/**
 * Limites de chaque offre, appliquées côté serveur.
 * L'assistant IA est inclus partout : sa limite sert seulement contre les abus et n'est jamais affichée comme un avantage.
 */
export const tierLimits: Record<Tier, { activeAvailabilities: number; activeMoments: number; aiPer30Days: number; boostsPerMonth: number }> = {
  free: { activeAvailabilities: 1, activeMoments: 3, aiPer30Days: 20, boostsPerMonth: 0 },
  plus: { activeAvailabilities: NO_LIMIT_DISPOS, activeMoments: Infinity, aiPer30Days: 200, boostsPerMonth: plans.plus.boostsPerMonth },
  black: { activeAvailabilities: NO_LIMIT_DISPOS, activeMoments: Infinity, aiPer30Days: 200, boostsPerMonth: plans.black.boostsPerMonth },
};

export const premiumPlan = {
  /** Offre gratuite : Moments à venir publiés en même temps. */
  freeActiveMoments: tierLimits.free.activeMoments,
  /** Durée d'un boost. */
  boostHours: 24,
} as const;

export function isPlanId(v: unknown): v is PlanId {
  return v === "plus" || v === "black";
}

/** Texte d'une limite de dispos : « 1 à la fois » ou « Sans limite ». */
export function disposLabel(n: number) {
  return n >= NO_LIMIT_DISPOS ? "Sans limite" : `${n} à la fois`;
}

type Cell = string | boolean;
const L = tierLimits;
export const planFeatures: { label: string; free: Cell; plus: Cell; black: Cell }[] = [
  { label: "Rejoindre des Moments", free: "Sans limite", plus: "Sans limite", black: "Sans limite" },
  { label: "Discussion, notes, profil, sécurité", free: true, plus: true, black: true },
  { label: "Assistant pour écrire ton Moment", free: true, plus: true, black: true },
  { label: "Créer des Moments", free: `${L.free.activeMoments} à venir`, plus: "Sans limite", black: "Sans limite" },
  { label: "Dire quand tu es libre (dispos)", free: disposLabel(L.free.activeAvailabilities), plus: "Sans limite", black: "Sans limite" },
  { label: "Qui a vu tes Moments", free: false, plus: true, black: true },
  { label: "Ton Moment en tête du fil 24 h", free: "À l'unité", plus: "1 par semaine", black: "Tous les jours" },
  { label: "Moments pour toi (suggestions)", free: false, plus: false, black: true },
  { label: "Moments réservés Black", free: false, plus: false, black: true },
  { label: "Thème noir et or + icône Black (au choix)", free: false, plus: false, black: true },
  { label: "Badge sur ton profil", free: false, plus: "Upclose+", black: "Black" },
];

/** Fonctions annoncées mais pas encore développées : jamais présentées comme incluses. */
export const comingSoon: Record<PlanId, string[]> = {
  plus: ["Vendre des places pour tes Moments (8 % de frais, payés par le participant)"],
  black: ["Vendre des places sans frais Upclose", "Moments qui reviennent chaque semaine", "Co-hôte", "Liste d'attente", "Tableau de suivi de tes Moments"],
};

/** Avantages de chaque offre, en mots simples, tels qu'ils sont réellement actifs dans l'app. */
export const planPerks: Record<Tier, { title: string; text: string }[]> = {
  free: [
    { title: "Rejoindre des Moments sans limite", text: "Ouvre toutes les fiches et demande ta place. Rejoindre un Moment ne coûte jamais rien." },
    { title: `Créer ${L.free.activeMoments} Moments à venir`, text: "Publie tes propres Moments, jusqu'à 3 en même temps." },
    { title: "Dire quand tu es libre", text: "Une dispo à la fois : dès qu'elle est passée, publie la suivante." },
    { title: "L'assistant écrit ton Moment", text: "Donne une idée, il propose le titre et le texte." },
    { title: "Booster un Moment à l'unité", text: "Ton Moment passe en tête du fil pendant 24 h, sans abonnement." },
    { title: "Discussion, notes, profil et sécurité", text: "Tout ce qui sert à se rencontrer en vrai reste gratuit." },
  ],
  plus: [
    { title: "Crée autant de Moments que tu veux", text: "Plus de limite à 3 Moments à venir." },
    { title: "Dis quand tu es libre, sans limite", text: "Plusieurs jours et créneaux à la fois." },
    { title: "Vois qui a regardé tes Moments", text: "Et invite les personnes intéressées." },
    { title: "Ton Moment en tête du fil, 1 fois par semaine", text: "Pendant 24 h, avec la mention « Mis en avant »." },
    { title: "Badge Upclose+", text: "Affiché sur ton profil." },
  ],
  black: [
    { title: "Tout Upclose+", text: "Moments et dispos sans limite, qui a vu tes Moments." },
    { title: "Ton Moment en tête du fil tous les jours", text: "Un boost de 24 h par jour, un Moment à la fois." },
    { title: "Moments pour toi", text: "Les Moments qui te ressemblent dans ta ville, avec la raison de chaque suggestion." },
    { title: "Moments réservés Black", text: "Crée et rejoins des Moments sélectifs, ouverts seulement aux membres Black." },
    { title: "Thème noir et or, icône Black", text: "Toute l'app passe en noir et or si tu le veux. Tu peux garder le thème classique." },
    { title: "Badge Black", text: "Affiché sur ton profil." },
  ],
};

type PremiumFields = { premiumUntil?: Date | string | null; premiumPlan?: string | null };

export function isPremium(u: PremiumFields | null | undefined, now = new Date()): boolean {
  if (!u?.premiumUntil) return false;
  return new Date(u.premiumUntil).getTime() > now.getTime();
}

export function tierOf(u: PremiumFields | null | undefined, now = new Date()): Tier {
  if (!isPremium(u, now)) return "free";
  return u?.premiumPlan === "black" ? "black" : "plus";
}
