/** Couleurs de l'appli : les mêmes rôles que le site (src/app/globals.css), thème sombre Upclose. */
export const colors = {
  bg: "#1d1626",
  surface: "#251d31",
  surface2: "#30273e",
  ink: "#faf6f0",
  ink2: "#d6cfdd",
  muted: "#a99fb4",
  border: "#382e46",
  primary: "#d03a6f",
  accent: "#a98bf5",
  violet: "#6d4fe0",
  coral: "#ef6a5a",
  magenta: "#d93d74",
  lilac: "#9a6cf0",
  night: "#1d1626",
  cream: "#faf6f0",
  success: "#5fd3a0",
  successSoft: "#173a2e",
  warn: "#f2c46b",
  warnSoft: "#3a2e14",
  danger: "#ff8094",
  dangerSoft: "#421c29",
  gold: "#d4af6a",
  /* Papier crème : tickets, feuille de Moment, polaroïds (texte encre dessus). */
  paper: "#faf6f0",
  paper2: "#efe6da",
  paperLine: "#d8cdbf",
  paperMuted: "#6b6075",
} as const;

/** Typo 2026-12 (comme le site) : titres Bricolage Grotesque très gras, textes Instrument Sans. */
export const fonts = {
  display: "BricolageGrotesque_800ExtraBold",
  displayBold: "BricolageGrotesque_700Bold",
  body: "InstrumentSans_400Regular",
  medium: "InstrumentSans_500Medium",
  semibold: "InstrumentSans_600SemiBold",
  bold: "InstrumentSans_700Bold",
} as const;

/** Couleur de chaque moment de la journée (même repère que le site). */
export const whenColors: Record<string, string> = { now: "#ef6a5a", tonight: "#d03a6f", tomorrow: "#faf6f0", weekend: "#9a6cf0", later: "#d8cdbf" };

export const radius = { sm: 10, md: 16, lg: 26, pill: 999 } as const;

/** Dégradés des cartes texte, mêmes thèmes que le site. */
export const textThemes: Record<string, [string, string]> = {
  dusk: ["#ef6a5a", "#6d4fe0"],
  ocean: ["#2a7de1", "#1d1626"],
  citrus: ["#f2a54a", "#d93d74"],
  plum: ["#9a6cf0", "#3a1f5e"],
  forest: ["#2f8f6b", "#16302a"],
  ink: ["#342a47", "#1d1626"],
};
