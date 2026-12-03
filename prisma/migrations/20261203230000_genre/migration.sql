-- Genre facultatif et accord des textes (féminin, masculin ou neutre).
ALTER TABLE "User" ADD COLUMN "gender" TEXT;
ALTER TABLE "User" ADD COLUMN "genderLabel" TEXT;
ALTER TABLE "User" ADD COLUMN "grammar" TEXT;
