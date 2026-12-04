-- CreateEnum
CREATE TYPE "MomentCircle" AS ENUM ('ALL', 'FIRST', 'ONLY');

-- AlterTable
ALTER TABLE "Moment" ADD COLUMN     "circle" "MomentCircle" NOT NULL DEFAULT 'ALL',
ADD COLUMN     "circleGroupId" TEXT,
ADD COLUMN     "circleUntil" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "Follow" (
    "followerId" TEXT NOT NULL,
    "followeeId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Follow_pkey" PRIMARY KEY ("followerId","followeeId")
);

-- CreateTable
CREATE TABLE "FollowGroup" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FollowGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FollowGroupMember" (
    "groupId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "FollowGroupMember_pkey" PRIMARY KEY ("groupId","userId")
);

-- CreateIndex
CREATE INDEX "Follow_followeeId_idx" ON "Follow"("followeeId");

-- CreateIndex
CREATE INDEX "FollowGroup_ownerId_idx" ON "FollowGroup"("ownerId");

-- CreateIndex
CREATE INDEX "FollowGroupMember_userId_idx" ON "FollowGroupMember"("userId");

-- AddForeignKey
ALTER TABLE "Moment" ADD CONSTRAINT "Moment_circleGroupId_fkey" FOREIGN KEY ("circleGroupId") REFERENCES "FollowGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Follow" ADD CONSTRAINT "Follow_followerId_fkey" FOREIGN KEY ("followerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Follow" ADD CONSTRAINT "Follow_followeeId_fkey" FOREIGN KEY ("followeeId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FollowGroup" ADD CONSTRAINT "FollowGroup_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FollowGroupMember" ADD CONSTRAINT "FollowGroupMember_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "FollowGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FollowGroupMember" ADD CONSTRAINT "FollowGroupMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
