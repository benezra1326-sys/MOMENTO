import * as SecureStore from "expo-secure-store";

/** Choix du thème, gardé sur le téléphone. Lu une seule fois au lancement : changer de thème relance l'appli. */
export const THEME_KEY = "upclose_theme";
function readTheme(): "clair" | "sombre" {
  try {
    return SecureStore.getItem(THEME_KEY) === "clair" ? "clair" : "sombre";
  } catch {
    return "sombre";
  }
}
export const themeName = readTheme();
export const isLight = themeName === "clair";

/** Couleurs de l'appli : les mêmes rôles que le site (src/app/globals.css), thème sombre Upclose. */
const dark = {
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
};

/** Mode clair (comme le site, html[data-theme="light"]) : fond crème, encre de nuit, mêmes accents. */
const light: typeof dark = {
  ...dark,
  bg: "#f7f2ea",
  surface: "#ffffff",
  surface2: "#efe8de",
  ink: "#1d1626",
  ink2: "#3d3347",
  muted: "#6b6075",
  border: "#e2d9cd",
  accent: "#6d4fe0",
  success: "#1f8a5c",
  successSoft: "#dff3ea",
  warn: "#9a6a12",
  warnSoft: "#f8ecd2",
  danger: "#c8324f",
  dangerSoft: "#fbe1e6",
  paper: "#ffffff",
  paper2: "#f3ede5",
};

export const colors = isLight ? light : dark;

/** Typo refonte 2026-12 (comme le site) : Instrument Sans partout, titres en demi-gras. */
export const fonts = {
  display: "InstrumentSans_600SemiBold",
  displayBold: "InstrumentSans_700Bold",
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
