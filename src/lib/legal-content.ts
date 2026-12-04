import { legal } from "@/config/legal";
import type { Locale } from "@/lib/i18n/core";

/** Textes juridiques (CGU et confidentialité), en français et en anglais. Une section = un titre et des paragraphes. */
export type LegalSection = { id?: string; title: string; paragraphs: string[] };
export type LegalDoc = { title: string; intro: string; updated: string; sections: LegalSection[] };

const contact = legal.contactEmail;
/** « Upclose, édité par X, » seulement quand l'éditeur a un autre nom que l'app. */
const byFr = legal.operator === "Upclose" ? "" : `, édité par ${legal.operator},`;
const byEn = legal.operator === "Upclose" ? "" : `, run by ${legal.operator},`;

const privacyFr: LegalDoc = {
  title: "Confidentialité",
  intro: "Ce que fait Upclose avec tes données, pourquoi, combien de temps, et comment les supprimer.",
  updated: "Dernière mise à jour",
  sections: [
    {
      title: "Qui est responsable",
      paragraphs: [
        `Le service est édité par ${legal.operator}. Pour toute question sur tes données ou pour exercer tes droits, écris à ${contact}.`,
      ],
    },
    {
      title: "Ce que nous collectons",
      paragraphs: [
        "Ton compte : nom, pseudo, adresse e-mail (ou numéro de téléphone si tu te connectes par SMS), mot de passe chiffré, ville, centres d'intérêt, goûts, texte de présentation, compte Instagram si tu l'ajoutes.",
        "Tes photos : photo de profil et photos de galerie. Elles sont visibles par les autres membres.",
        "Si tu te connectes avec Google, Facebook ou Apple, nous recevons seulement ton nom, ton adresse e-mail et un identifiant propre à Upclose. Nous ne publions rien sur ces comptes.",
        "Ce que tu fais dans l'app : Moments créés ou rejoints, disponibilités, demandes, invitations, messages dans les discussions de Moment, souvenirs partagés, notifications, signalements et blocages.",
        "Les notes après un Moment : étoiles, qualités et absences. Le commentaire écrit reste privé : seule l'équipe de modération peut le lire. Sur un profil, on affiche seulement une synthèse.",
        "Les visites : quand tu ouvres le Moment de quelqu'un, la visite est enregistrée. Les membres Upclose Black voient qui a consulté leurs Moments pendant 30 jours. Les visites de profil ne sont ni enregistrées ni montrées.",
        "Des journaux de sécurité : tentatives de connexion, limites anti-abus. L'adresse IP n'y est pas conservée en clair, seulement une empreinte chiffrée.",
      ],
    },
    {
      id: "certification",
      title: "La certification du profil",
      paragraphs: [
        "Pour créer, rejoindre ou publier, on te demande ta date de naissance et une courte vidéo selfie. La vidéo elle-même n'est pas conservée : ton téléphone en extrait quelques images, regroupées en une planche.",
        "Cette planche est comparée à ta photo de profil, par un outil d'intelligence artificielle quand il est activé, sinon par l'équipe de modération. Elle sert aussi à revérifier ton profil quand tu changes de photo.",
        "Elle est conservée tant que ton compte existe, et supprimée quand tu supprimes ton compte. Ta date de naissance sert seulement à vérifier que tu as 18 ans ou plus, et à décider si les Moments 18+ peuvent t'être montrés. Elle n'est pas affichée.",
      ],
    },
    {
      title: "Paiements",
      paragraphs: [
        "Les abonnements Upclose+ et Upclose Black sont payés via Stripe. Nous ne voyons jamais ton numéro de carte. Nous gardons seulement ton offre, ses dates et un identifiant client Stripe.",
      ],
    },
    {
      title: "Pourquoi nous les utilisons",
      paragraphs: [
        "Pour faire fonctionner l'app : te connecter, afficher les Moments, mettre en relation hôtes et participants, te proposer des Moments selon tes goûts, assurer la sécurité et la modération.",
        "Tes données ne sont jamais vendues ni utilisées pour de la publicité.",
      ],
    },
    {
      title: "Où elles sont stockées et qui y a accès",
      paragraphs: [
        `Sur des serveurs situés dans l'Union européenne : ${legal.hosting}. Les photos sont stockées chez Vercel. Les e-mails sont envoyés par Resend, les SMS par Twilio, les paiements par Stripe.`,
        "Quand l'assistant de création ou la vérification automatique sont activés, le texte de ta demande ou les images de la certification sont envoyés à un fournisseur d'intelligence artificielle (Anthropic) uniquement pour produire la réponse.",
      ],
    },
    {
      title: "Combien de temps",
      paragraphs: [
        "Tes données sont gardées tant que ton compte existe.",
        "Quand tu supprimes ton compte, nous effaçons ton profil, tes photos, ta date de naissance, ta planche de certification, tes disponibilités, tes visites et tes sessions. Tes Moments à venir sont annulés. Il reste une fiche anonyme « Compte supprimé », pour que les signalements et les notes déjà données restent cohérents.",
        "Les journaux de sécurité sont gardés quelques semaines. Stripe garde les factures le temps imposé par la loi.",
      ],
    },
    {
      id: "suppression",
      title: "Tes droits et la suppression de tes données",
      paragraphs: [
        "Tu peux à tout moment voir et corriger ton profil dans l'app, masquer les Moments 18+, bloquer ou signaler quelqu'un.",
        "Pour tout supprimer : Profil → Réglages → « Supprimer mon compte ». C'est immédiat.",
        `Tu peux aussi demander une copie de tes données, t'opposer à un traitement ou poser une question en écrivant à ${contact}. Nous répondons sous un mois. Tu peux aussi saisir l'autorité de protection des données de ton pays (en Espagne : AEPD ; en France : CNIL).`,
        "Si tu t'es connecté(e) avec Facebook, tu peux aussi retirer Upclose dans Facebook → Paramètres → Applications et sites web, puis supprimer ton compte Upclose comme indiqué ci-dessus.",
      ],
    },
  ],
};

const privacyEn: LegalDoc = {
  title: "Privacy",
  intro: "What Upclose does with your data, why, for how long, and how to delete it.",
  updated: "Last updated",
  sections: [
    { title: "Who is responsible", paragraphs: [`The service is run by ${legal.operator}. For any question about your data or to exercise your rights, write to ${contact}.`] },
    {
      title: "What we collect",
      paragraphs: [
        "Your account: name, username, email address (or phone number if you sign in by SMS), hashed password, city, interests, tastes, bio, Instagram handle if you add it.",
        "Your photos: profile photo and gallery photos. Other members can see them.",
        "If you sign in with Google, Facebook or Apple, we only receive your name, email address and an identifier specific to Upclose. We never post on those accounts.",
        "What you do in the app: Moments created or joined, availabilities, requests, invitations, messages in Moment chats, shared memories, notifications, reports and blocks.",
        "Ratings after a Moment: stars, qualities and no-shows. The written comment stays private: only the moderation team can read it. Profiles only show a summary.",
        "Visits: when you open someone's Moment, the visit is recorded. Upclose Black members can see who viewed their Moments over the last 30 days. Profile visits are neither recorded nor shown.",
        "Security logs: sign-in attempts and anti-abuse limits. IP addresses are not stored in clear, only as a hashed fingerprint.",
      ],
    },
    {
      id: "certification",
      title: "Profile verification",
      paragraphs: [
        "To create, join or publish, we ask for your date of birth and a short selfie video. The video itself is not kept: your phone extracts a few frames, combined into one contact sheet.",
        "That sheet is compared with your profile photo, by an AI tool when it is enabled, otherwise by the moderation team. It is also used to re-check your profile when you change your photo.",
        "It is kept as long as your account exists and deleted when you delete your account. Your date of birth is only used to check that you are 18 or older and whether 18+ Moments may be shown to you. It is never displayed.",
      ],
    },
    { title: "Payments", paragraphs: ["Upclose+ and Upclose Black subscriptions are paid through Stripe. We never see your card number. We only keep your plan, its dates and a Stripe customer ID."] },
    {
      title: "Why we use it",
      paragraphs: [
        "To run the app: sign you in, show Moments, connect hosts and guests, suggest Moments based on your tastes, keep the community safe and moderate it.",
        "Your data is never sold or used for advertising.",
      ],
    },
    {
      title: "Where it is stored and who can access it",
      paragraphs: [
        "On servers in the European Union: Vercel (Paris region) and Supabase (Paris). Photos are stored with Vercel. Emails are sent by Resend, SMS by Twilio, payments by Stripe.",
        "When the creation assistant or automatic verification are enabled, the text of your request or the verification frames are sent to an AI provider (Anthropic) only to produce the answer.",
      ],
    },
    {
      title: "How long",
      paragraphs: [
        "Your data is kept as long as your account exists.",
        "When you delete your account, we erase your profile, photos, date of birth, verification sheet, availabilities, visits and sessions. Your upcoming Moments are cancelled. An anonymous « Deleted account » record remains so that reports and ratings already given stay consistent.",
        "Security logs are kept for a few weeks. Stripe keeps invoices for as long as the law requires.",
      ],
    },
    {
      id: "suppression",
      title: "Your rights and deleting your data",
      paragraphs: [
        "You can view and edit your profile in the app at any time, hide 18+ Moments, block or report someone.",
        "To delete everything: Profile → Settings → « Delete my account ». It is immediate.",
        `You can also ask for a copy of your data, object to processing or ask a question by writing to ${contact}. We answer within a month. You can also contact your country's data protection authority (Spain: AEPD; France: CNIL).`,
        "If you signed in with Facebook, you can also remove Upclose in Facebook → Settings → Apps and websites, then delete your Upclose account as described above.",
      ],
    },
  ],
};

const termsFr: LegalDoc = {
  title: "Conditions d'utilisation",
  intro: "Les règles d'Upclose, pour que chaque Moment se passe bien. En créant un compte, tu les acceptes.",
  updated: "Dernière mise à jour",
  sections: [
    {
      title: "Ce qu'est Upclose",
      paragraphs: [
        `Upclose${byFr} aide des personnes à se retrouver en vrai autour de Moments : un dîner, une sortie, un sport, une soirée. Upclose met en relation, mais n'organise pas les Moments et n'y participe pas : chaque hôte et chaque participant reste responsable de ce qu'il fait.`,
      ],
    },
    {
      title: "Ton compte",
      paragraphs: [
        "Upclose est réservé aux personnes de 18 ans ou plus. Un compte correspond à une seule vraie personne : pas de faux profil, pas de photo de quelqu'un d'autre, pas de compte partagé.",
        "Pour créer, rejoindre ou publier, tu dois certifier ton profil (date de naissance et vidéo selfie). Tu gardes ton mot de passe pour toi.",
      ],
    },
    {
      id: "regles",
      title: "Les règles de la communauté",
      paragraphs: [
        "Sois honnête : un Moment décrit ce qui va vraiment se passer, au lieu et à l'heure indiqués. Si tu ne peux plus venir, retire-toi dans l'app le plus tôt possible.",
        "Respecte les autres : pas d'insulte, de harcèlement, de discrimination, de menace ni d'insistance après un refus.",
        "Le consentement passe avant tout : personne ne doit se sentir obligé de rester, de boire, de suivre le groupe ou d'avoir un contact physique.",
        "Interdit : vendre ou acheter des services sexuels, l'escorting, la prostitution, la drogue, les armes, les arnaques, la publicité ou la prospection commerciale non annoncée.",
        "Les Moments 18+ « Club & nuit » concernent les sorties en club, les soirées et la vie nocturne entre adultes. Ils suivent les mêmes règles, et ne sont jamais montrés aux mineurs.",
        "Ne partage jamais de données bancaires dans l'app, et ne publie pas l'adresse ou les informations privées de quelqu'un d'autre.",
      ],
    },
    {
      title: "Ta sécurité",
      paragraphs: [
        "Retrouve-toi d'abord dans un lieu public, préviens un proche, et pars si tu ne te sens pas à l'aise. L'adresse exacte n'est donnée qu'aux participants confirmés.",
        "En cas de danger immédiat, appelle le 112.",
      ],
    },
    {
      title: "Signaler et sanctionner",
      paragraphs: [
        "Tu peux signaler un profil ou un Moment, et bloquer une personne, à tout moment. La personne n'est pas prévenue.",
        "L'équipe de modération peut retirer un contenu, suspendre ou fermer un compte qui ne respecte pas ces règles, sans préavis en cas de faute grave.",
      ],
    },
    {
      title: "Abonnements",
      paragraphs: [
        "Upclose+ et Upclose Black sont des abonnements mensuels ou annuels, payés via Stripe, renouvelés automatiquement. Tu peux les résilier à tout moment depuis la page Offres : ils restent actifs jusqu'à la fin de la période payée.",
        "Les fonctions marquées « Bientôt » ne sont pas encore incluses.",
      ],
    },
    {
      title: "Ce que tu publies",
      paragraphs: [
        "Tu restes propriétaire de tes photos et textes. Tu autorises Upclose à les afficher dans l'app pour faire fonctionner le service, tant qu'ils sont en ligne.",
        "Tu ne publies que des contenus que tu as le droit de partager.",
      ],
    },
    {
      title: "Responsabilité et changements",
      paragraphs: [
        "Upclose fait de son mieux pour que l'app fonctionne et que la communauté soit sûre, mais ne peut pas garantir le comportement des membres pendant les Moments.",
        "Ces conditions peuvent évoluer : en cas de changement important, tu seras prévenu(e) dans l'app. Elles sont soumises au droit espagnol.",
        `Une question ? Écris à ${contact}.`,
      ],
    },
  ],
};

const termsEn: LegalDoc = {
  title: "Terms of use",
  intro: "Upclose's rules, so every Moment goes well. By creating an account, you accept them.",
  updated: "Last updated",
  sections: [
    {
      title: "What Upclose is",
      paragraphs: [
        `Upclose${byEn} helps people meet in real life around Moments: a dinner, an outing, a sport, a party. Upclose connects people but does not organise Moments or take part in them: each host and guest is responsible for what they do.`,
      ],
    },
    {
      title: "Your account",
      paragraphs: [
        "Upclose is only for people aged 18 or older. One account is one real person: no fake profiles, no photos of someone else, no shared accounts.",
        "To create, join or publish, you must verify your profile (date of birth and selfie video). Keep your password to yourself.",
      ],
    },
    {
      id: "regles",
      title: "Community rules",
      paragraphs: [
        "Be honest: a Moment describes what will really happen, at the place and time shown. If you can no longer come, leave in the app as early as possible.",
        "Respect others: no insults, harassment, discrimination, threats or pushing after a no.",
        "Consent comes first: nobody should feel forced to stay, drink, follow the group or have physical contact.",
        "Forbidden: selling or buying sexual services, escorting, prostitution, drugs, weapons, scams, undisclosed advertising or sales.",
        "18+ « Club & night » Moments are about clubbing, parties and nightlife between adults. The same rules apply, and they are never shown to minors.",
        "Never share bank details in the app, and never post someone else's address or private information.",
      ],
    },
    {
      title: "Your safety",
      paragraphs: [
        "Meet in a public place first, tell someone close to you, and leave if you don't feel comfortable. The exact address is only given to confirmed guests.",
        "In immediate danger, call 112.",
      ],
    },
    {
      title: "Reporting and sanctions",
      paragraphs: [
        "You can report a profile or a Moment, and block someone, at any time. The person is not told.",
        "The moderation team can remove content, suspend or close an account that breaks these rules, without notice for serious breaches.",
      ],
    },
    {
      title: "Subscriptions",
      paragraphs: [
        "Upclose+ and Upclose Black are monthly or yearly subscriptions, paid through Stripe and renewed automatically. You can cancel at any time from the Plans page: they stay active until the end of the paid period.",
        "Features marked « Coming soon » are not included yet.",
      ],
    },
    {
      title: "What you post",
      paragraphs: [
        "You keep ownership of your photos and texts. You allow Upclose to show them in the app to run the service, as long as they are online.",
        "Only post content you have the right to share.",
      ],
    },
    {
      title: "Liability and changes",
      paragraphs: [
        "Upclose does its best to keep the app working and the community safe, but cannot guarantee how members behave during Moments.",
        "These terms may change: for important changes, you will be told in the app. They are governed by Spanish law.",
        `A question? Write to ${contact}.`,
      ],
    },
  ],
};

export function privacyDoc(locale: Locale): LegalDoc {
  return locale === "fr" ? privacyFr : privacyEn;
}
export function termsDoc(locale: Locale): LegalDoc {
  return locale === "fr" ? termsFr : termsEn;
}
