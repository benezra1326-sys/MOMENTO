/** Pages accessibles sans être connecté. Tout le reste de l'app exige une session. */
export const PUBLIC_PATHS = ["/connexion", "/inscription", "/mot-de-passe-oublie", "/nouveau-mot-de-passe", "/verifier-email", "/confidentialite", "/cgu", "/robots.txt", "/sitemap.xml", "/bo/connexion"];

/** Fiche d'un Moment partagé : visible avant l'inscription (sans adresse ni participants). */
const SHARED_MOMENT = /^\/moments\/(?!nouveau$)[A-Za-z0-9_-]+$/;

/** Lien « Prévenir un proche » : lisible sans compte (jeton privé, expire après le Moment). */
const PROCHE_LINK = /^\/proche\/[A-Za-z0-9_-]+$/;

/** Lien d'invitation personnel : visible avant l'inscription. */
const INVITE_LINK = /^\/invitation\/[A-Za-z0-9_-]+$/;

/** Pages ouvertes aux comptes en liste d'attente (le reste de l'app les renvoie vers /attente). */
const WAITLIST_PATHS = ["/attente", "/moi/certification", "/cgu", "/confidentialite", "/verifier-email", "/nouveau-mot-de-passe"];

export function isWaitlistPath(path: string) {
  return INVITE_LINK.test(path) || WAITLIST_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
}

export function isPublicPath(path: string) {
  // « / » : page d'accueil des visiteurs (présentation + aperçu des Moments), le feed une fois connecté.
  if (path === "/") return true;
  return SHARED_MOMENT.test(path) || PROCHE_LINK.test(path) || INVITE_LINK.test(path) || PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
}
