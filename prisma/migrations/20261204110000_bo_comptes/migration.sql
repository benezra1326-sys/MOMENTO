-- Comptes du back-office (identifiant + mot de passe), distincts des comptes de l'app.
CREATE TABLE "BoAccount" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'viewer',
    "passwordChangedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "disabledAt" TIMESTAMP(3),
    "lastLoginAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BoAccount_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "BoAccount_username_key" ON "BoAccount"("username");
-- Même protection que les autres tables (RLS activée, le propriétaire momento_app n'est pas concerné).
ALTER TABLE "BoAccount" ENABLE ROW LEVEL SECURITY;
