/** Couleurs de l'appli : les mêmes rôles que le site (src/app/globals.css), thème sombre Upclose. */
export const colors = {
  bg: "#1d1626",
  surface: "#28203a",
  surface2: "#342a47",
  ink: "#faf6f0",
  ink2: "#d6cfdd",
  muted: "#a99fb4",
  border: "#3d3449",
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
} as const;

export const fonts = {
  display: "Fraunces_600SemiBold",
  body: "Inter_400Regular",
  medium: "Inter_500Medium",
  semibold: "Inter_600SemiBold",
  bold: "Inter_700Bold",
} as const;

export const radius = { sm: 10, md: 16, lg: 22, pill: 999 } as const;

/** Dégradés des cartes texte, mêmes thèmes que le site. */
export const textThemes: Record<string, [string, string]> = {
  dusk: ["#ef6a5a", "#6d4fe0"],
  ocean: ["#2a7de1", "#1d1626"],
  citrus: ["#f2a54a", "#d93d74"],
  plum: ["#9a6cf0", "#3a1f5e"],
  forest: ["#2f8f6b", "#16302a"],
  ink: ["#342a47", "#1d1626"],
};
