-- E-mail des accès au back-office, pour « Mot de passe oublié ».
ALTER TABLE "BoAccount" ADD COLUMN "email" TEXT;
CREATE UNIQUE INDEX "BoAccount_email_key" ON "BoAccount"("email");
