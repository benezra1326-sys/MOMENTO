/**
 * Prix d'Upclose dans le monde (grille validée par Avishay le 2026-12-08).
 * Les offres sont les mêmes partout ; seul le prix change, en monnaie locale, selon 4 zones de pouvoir d'achat :
 * A (pays riches hors zone euro), B (zone euro, Japon, Corée), C (pays émergents), D (pouvoir d'achat bas).
 * Upclose+ suit le pouvoir d'achat ; Black baisse peu (comme Raya+, presque le même prix partout).
 * Montants en plus petite unité de la monnaie (centimes ; yens et wons entiers), comme Stripe les attend.
 */
export type Zone = "A" | "B" | "C" | "D";

export type PriceBook = {
  id: string;
  zone: Zone;
  currency: string;
  plus: { month: number; year: number };
  black: { month: number; year: number };
  /** Upclose+ mensuel pour les 500 premiers abonnés de chaque ville (« Membre fondateur »). */
  founderMonth: number;
  /** Un boost de 24 h acheté à l'unité. */
  boost: number;
};

function book(id: string, zone: Zone, currency: string, plusMonth: number, plusYear: number, blackMonth: number, blackYear: number, founderMonth: number, boost: number): PriceBook {
  return { id, zone, currency, plus: { month: plusMonth, year: plusYear }, black: { month: blackMonth, year: blackYear }, founderMonth, boost };
}

export const priceBooks = {
  // Zone A
  us: book("us", "A", "usd", 1499, 9999, 2999, 24999, 999, 299),
  gb: book("gb", "A", "gbp", 1299, 8999, 2499, 19999, 899, 249),
  ca: book("ca", "A", "cad", 1999, 13999, 3999, 32999, 1399, 399),
  au: book("au", "A", "aud", 2299, 15999, 4499, 36999, 1599, 449),
  ch: book("ch", "A", "chf", 1490, 9900, 2990, 24900, 990, 290),
  ae: book("ae", "A", "aed", 5499, 36900, 10999, 91900, 3699, 1099),
  // Zone B
  eu: book("eu", "B", "eur", 1499, 9900, 2999, 24900, 999, 299),
  jp: book("jp", "B", "jpy", 2400, 16000, 4800, 40000, 1600, 480),
  kr: book("kr", "B", "krw", 21000, 140000, 42000, 350000, 14000, 4200),
  // Zone C
  br: book("br", "C", "brl", 3490, 24900, 9990, 79900, 2490, 790),
  mx: book("mx", "C", "mxn", 14900, 99900, 39900, 319900, 9900, 1900),
  tr: book("tr", "C", "try", 39900, 279900, 99900, 799900, 26900, 4900),
  th: book("th", "C", "thb", 24900, 169000, 59000, 479000, 16900, 3500),
  pl: book("pl", "C", "pln", 3999, 27999, 9999, 79999, 2699, 499),
  c: book("c", "C", "usd", 799, 5499, 1999, 15999, 549, 99),
  // Zone D
  in: book("in", "D", "inr", 49900, 349900, 149900, 1199900, 33900, 9900),
  d: book("d", "D", "usd", 499, 3499, 1499, 11999, 349, 99),
} satisfies Record<string, PriceBook>;

export type PriceBookId = keyof typeof priceBooks;

const EURO = "AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK MC AD SM VA ME XK".split(" ");
const ZONE_A_USD = "US PR SA QA KW BH OM IL SG HK NO SE DK IS NZ LI".split(" ");
const ZONE_C_USD = "AR CO CL PE UY CR PA DO EC GT MY CZ HU RO BG RS ZA CN TW".split(" ");
const ZONE_D_USD = "ID PH VN EG NG PK BD KE MA DZ TN GH LK NP".split(" ");

const byCountry: Record<string, PriceBookId> = {
  GB: "gb", CA: "ca", AU: "au", CH: "ch", AE: "ae",
  JP: "jp", KR: "kr", BR: "br", MX: "mx", TR: "tr", TH: "th", PL: "pl", IN: "in",
};
for (const c of EURO) byCountry[c] = "eu";
for (const c of ZONE_A_USD) byCountry[c] = "us";
for (const c of ZONE_C_USD) byCountry[c] = "c";
for (const c of ZONE_D_USD) byCountry[c] = "d";

/** Grille du pays (code ISO à 2 lettres). Pays inconnu : la grille européenne, celle du lancement (Espagne, France). */
export function priceBookFor(country: string | null | undefined): PriceBook {
  const id = country ? byCountry[country.trim().toUpperCase()] : undefined;
  return priceBooks[id ?? "eu"];
}

export function isPriceBookId(v: unknown): v is PriceBookId {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(priceBooks, v);
}

/** Pays du visiteur d'après l'hébergeur (Vercel, Cloudflare). Sur le site uniquement : les apps passent par les stores. */
export function countryFromHeaders(h: Pick<Headers, "get">): string | null {
  const c = h.get("x-vercel-ip-country") ?? h.get("cf-ipcountry");
  return c && /^[A-Za-z]{2}$/.test(c) ? c.toUpperCase() : null;
}

const ZERO_DECIMAL = new Set(["jpy", "krw"]);

/** Montant Stripe → valeur affichable (14,99 ; 2 400). */
export function majorUnits(amount: number, currency: string) {
  return ZERO_DECIMAL.has(currency) ? amount : amount / 100;
}

/** « 14,99 € », « 14,99 $US », « 2 400 ¥ » ; les montants ronds sans décimales (« 99 € »). */
export function formatPrice(amount: number, currency: string, locale = "fr-FR") {
  const value = majorUnits(amount, currency);
  const whole = Number.isInteger(value);
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(value);
}

/** Prix mensuel d'un abonnement annuel, arrondi à l'unité monétaire inférieure (centime, yen). */
export function perMonth(yearAmount: number) {
  return Math.floor(yearAmount / 12);
}

/** Places « Membre fondateur » à prix réduit par ville. */
export const FOUNDER_SEATS_PER_CITY = 500;

/** Taux approximatifs vers l'euro, seulement pour les totaux du back-office (le vrai montant est celui de Stripe). */
const EUR_PER_UNIT: Record<string, number> = {
  eur: 1, usd: 0.86, gbp: 1.15, cad: 0.62, aud: 0.57, chf: 1.07, aed: 0.23, jpy: 0.0056, krw: 0.00059,
  brl: 0.16, mxn: 0.047, try: 0.017, thb: 0.026, pln: 0.24, inr: 0.0098,
};

/** Montant Stripe d'une grille → euros (approximatif), en centimes d'euro. */
export function approxEurCents(amount: number, currency: string) {
  return Math.round(majorUnits(amount, currency) * (EUR_PER_UNIT[currency] ?? 1) * 100);
}

type SubFields = { premiumPlan?: string | null; premiumInterval?: string | null; premiumPriceBook?: string | null; premiumFounder?: boolean | null };

/** Revenu mensuel d'un abonnement, en centimes d'euro (approximatif hors zone euro). Pour les tableaux du back-office. */
export function monthlyEurCents(s: SubFields) {
  const book = priceBooks[isPriceBookId(s.premiumPriceBook) ? s.premiumPriceBook : "eu"];
  const plan = s.premiumPlan === "black" ? "black" : "plus";
  const amount = s.premiumInterval === "year" ? book[plan].year / 12 : plan === "plus" && s.premiumFounder ? book.founderMonth : book[plan].month;
  return approxEurCents(amount, book.currency);
}
