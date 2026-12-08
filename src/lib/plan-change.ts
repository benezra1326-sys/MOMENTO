import { type Interval, type PlanId } from "./premium";
import { priceBooks } from "./pricing";

/** Valeur relative des offres (grille européenne) : seule la proportion compte, quelle que soit la monnaie. */
const value = (plan: PlanId, interval: Interval) => priceBooks.eu[plan][interval];

const periodDays = (i: Interval) => (i === "year" ? 365 : 30);

/**
 * Changement d'offre en cours d'abonnement : le temps déjà payé n'est jamais perdu.
 * La valeur restante de l'offre actuelle (jours restants × prix par jour) est convertie en jours
 * de la nouvelle offre, ajoutés à la nouvelle période.
 */
export function convertRemaining(
  current: { plan: PlanId; interval: Interval; until: Date | null },
  target: { plan: PlanId; interval: Interval },
  now = new Date(),
): { remainingDays: number; creditDays: number } {
  if (!current.until || current.until <= now) return { remainingDays: 0, creditDays: 0 };
  const remaining = (current.until.getTime() - now.getTime()) / 86400_000;
  const perDayNow = value(current.plan, current.interval) / periodDays(current.interval);
  const perDayTarget = value(target.plan, target.interval) / periodDays(target.interval);
  if (!(perDayTarget > 0)) return { remainingDays: Math.floor(remaining), creditDays: 0 };
  return { remainingDays: Math.floor(remaining), creditDays: Math.floor((remaining * perDayNow) / perDayTarget) };
}

export function newPeriodEnd(target: { interval: Interval }, creditDays: number, now = new Date()) {
  return new Date(now.getTime() + (periodDays(target.interval) + creditDays) * 86400_000);
}
