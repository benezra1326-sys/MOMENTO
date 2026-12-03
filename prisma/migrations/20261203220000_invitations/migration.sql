-- Lancement sur invitation : statut d'accès, parrain, liste d'attente et invitations personnelles.
ALTER TABLE "User" ADD COLUMN "accessStatus" TEXT NOT NULL DEFAULT 'WAITLIST';
ALTER TABLE "User" ADD COLUMN "accessGrantedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "invitedById" TEXT;
ALTER TABLE "User" ADD COLUMN "waitlistAppliedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "waitlistNote" TEXT NOT NULL DEFAULT '';
ALTER TABLE "User" ADD COLUMN "waitlistSponsor" TEXT NOT NULL DEFAULT '';

-- Tous les comptes existants restent membres (fondateurs).
UPDATE "User" SET "accessStatus" = 'MEMBER', "accessGrantedAt" = "createdAt";

CREATE INDEX "User_accessStatus_waitlistAppliedAt_idx" ON "User"("accessStatus", "waitlistAppliedAt");
ALTER TABLE "User" ADD CONSTRAINT "User_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "Invitation" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "inviterId" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "usedById" TEXT,
    "usedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Invitation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Invitation_code_key" ON "Invitation"("code");
CREATE UNIQUE INDEX "Invitation_usedById_key" ON "Invitation"("usedById");
CREATE INDEX "Invitation_inviterId_createdAt_idx" ON "Invitation"("inviterId", "createdAt");
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_inviterId_fkey" FOREIGN KEY ("inviterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_usedById_fkey" FOREIGN KEY ("usedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Même défense que les autres tables (le rôle propriétaire de l'app n'est pas concerné).
ALTER TABLE "Invitation" ENABLE ROW LEVEL SECURITY;
