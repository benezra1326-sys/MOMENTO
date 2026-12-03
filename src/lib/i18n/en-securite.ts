import type { Pattern } from "./core";

/** Anglais des textes ajoutés pour la sécurité, les comptes et les pages juridiques (décembre 2026). */
export const enSecurite: Record<string, string> = {
  "Conditions d'utilisation": "Terms of use",
  Accueil: "Home",
  Fermer: "Close",
  "Masquer le mot de passe": "Hide password",
  "Afficher le mot de passe": "Show password",
  "Ton mot de passe est changé. Tu es connecté.": "Your password has been changed. You're logged in.",
  "Ton compte a bien été supprimé. Merci d'être passé par Upclose.": "Your account has been deleted. Thanks for trying Upclose.",
  "J'ai 18 ans ou plus et j'accepte les": "I'm 18 or older and I accept the",
  "conditions d'utilisation et les règles de la communauté": "terms of use and community rules",
  ". Mes données sont traitées comme expliqué dans la page": ". My data is handled as explained on the",
  "Ce champ est obligatoire.": "This field is required.",
  "Valeur invalide.": "Invalid value.",
  "Format invalide.": "Invalid format.",
  "Choix invalide.": "Invalid choice.",
  "Date invalide.": "Invalid date.",
  "8 caractères minimum, sans compter les espaces.": "At least 8 characters, not counting spaces.",
  "Ce mot de passe est trop facile à deviner. Choisis-en un autre.": "This password is too easy to guess. Pick another one.",
  "Tu ne peux pas te signaler toi-même.": "You can't report yourself.",
  "Cette photo n'a pas été envoyée depuis ton compte.": "This photo wasn't uploaded from your account.",
};

export const enSecuritePatterns: Pattern[] = [
  [/^(\d+) caractères minimum\.$/, "At least $1 characters."],
  [/^(\d+) caractères maximum\.$/, "$1 characters maximum."],
  [/^Au moins (\d+)\.$/, "At least $1."],
  [/^(\d+) maximum\.$/, "$1 maximum."],
];
