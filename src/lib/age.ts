/** Vrai quand la date de naissance connue donne moins de 18 ans. */
export function isKnownMinor(birthDate: Date | null | undefined, now = new Date()): boolean {
  if (!birthDate) return false;
  const adultFrom = new Date(birthDate);
  adultFrom.setUTCFullYear(adultFrom.getUTCFullYear() + 18);
  return adultFrom.getTime() > now.getTime();
}

/** Né à cette date ou avant : majeur aujourd'hui. */
export function adultCutoff(now = new Date()): Date {
  const d = new Date(now);
  d.setUTCFullYear(d.getUTCFullYear() - 18);
  return d;
}
