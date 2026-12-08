-- Grille de prix mondiale (2026-12-08) : grille de l'abonnement, membres fondateurs, boosts à l'unité.
ALTER TABLE "User" ADD COLUMN "premiumPriceBook" TEXT,
ADD COLUMN "premiumFounder" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "boostCredits" INTEGER NOT NULL DEFAULT 0;
