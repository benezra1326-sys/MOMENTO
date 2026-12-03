-- Proches : partage d'un Moment avec un proche (lien privé) et liste de proches qui suivent mes Moments.
CREATE TABLE "CloseFriend" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "friendId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CloseFriend_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SafetyShare" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "momentId" TEXT NOT NULL,
    "untilAt" TIMESTAMP(3) NOT NULL,
    "acceptedById" TEXT,
    "acceptedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SafetyShare_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CloseFriend_ownerId_friendId_key" ON "CloseFriend"("ownerId", "friendId");
CREATE INDEX "CloseFriend_friendId_idx" ON "CloseFriend"("friendId");
CREATE UNIQUE INDEX "SafetyShare_tokenHash_key" ON "SafetyShare"("tokenHash");
CREATE INDEX "SafetyShare_ownerId_createdAt_idx" ON "SafetyShare"("ownerId", "createdAt");

ALTER TABLE "CloseFriend" ADD CONSTRAINT "CloseFriend_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CloseFriend" ADD CONSTRAINT "CloseFriend_friendId_fkey" FOREIGN KEY ("friendId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SafetyShare" ADD CONSTRAINT "SafetyShare_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SafetyShare" ADD CONSTRAINT "SafetyShare_acceptedById_fkey" FOREIGN KEY ("acceptedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Même défense que les autres tables (voir 20261202100000_rls_defense).
ALTER TABLE "CloseFriend" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SafetyShare" ENABLE ROW LEVEL SECURITY;
