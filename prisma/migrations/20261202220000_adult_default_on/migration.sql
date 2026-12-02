-- Moments 18+ affichés par défaut (décision du 2026-12-02), chacun peut les masquer.
ALTER TABLE "User" ALTER COLUMN "showAdult" SET DEFAULT true;

-- Comptes qui n'ont jamais fait de choix (jamais activé : adultConfirmedAt vide) : on les affiche.
-- Ceux qui les ont activés puis masqués gardent leur choix.
UPDATE "User" SET "showAdult" = true WHERE "showAdult" = false AND "adultConfirmedAt" IS NULL;
