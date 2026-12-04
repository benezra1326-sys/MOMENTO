-- Planches de vérification : gardées en base, privées (servies seulement à la modération), plus jamais en stockage public.
ALTER TABLE "PhotoVerification" ADD COLUMN "selfieData" BYTEA;
ALTER TABLE "PhotoVerification" ADD COLUMN "selfieType" TEXT;

-- Les visites de profil ne sont plus comptées (2026-12-04) : on efface celles déjà enregistrées.
DELETE FROM "ProfileView" WHERE "target" = 'profile';
