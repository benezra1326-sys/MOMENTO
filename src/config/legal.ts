/**
 * Identité de l'éditeur affichée dans les CGU et la page Confidentialité.
 * TODO (Avishay) : confirmer le nom légal de l'éditeur (autónomo : nom complet, NIF, adresse)
 * et l'adresse de contact réelle avant le lancement public. Tant que ce n'est pas fait,
 * l'éditeur affiché est « Upclose » et l'adresse ci-dessous doit exister et être relevée.
 */
export const legal = {
  operator: "Upclose",
  contactEmail: "contact@upclose.world",
  /** Date de la dernière mise à jour des textes (ISO). */
  updatedAt: "2026-12-03",
  hosting: "Vercel (région Paris) et Supabase (Paris, Union européenne)",
} as const;
