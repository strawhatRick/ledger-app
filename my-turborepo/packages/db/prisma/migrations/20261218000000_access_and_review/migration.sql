-- CreateEnum
CREATE TYPE "ProjectRole" AS ENUM ('ACCOUNTANT', 'SITE_MANAGER', 'APPROVER');

-- AlterTable
ALTER TABLE "StagingEntry" ADD COLUMN     "createdBy" TEXT,
ADD COLUMN     "creatorRole" TEXT;

-- AlterTable
ALTER TABLE "LedgerEntry" ADD COLUMN     "reversalOf" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "googleSub" TEXT,
ADD COLUMN     "phone" TEXT,
ALTER COLUMN "email" DROP NOT NULL;

-- AlterTable
ALTER TABLE "TenantMembership" ADD COLUMN     "active" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "AsyncOperation" ADD COLUMN     "actorId" TEXT,
ADD COLUMN     "projectId" TEXT;

-- CreateTable
CREATE TABLE "LoginSession" (
    "digest" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoginSession_pkey" PRIMARY KEY ("digest")
);

-- CreateTable
CREATE TABLE "ProjectGrant" (
    "membershipId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "role" "ProjectRole" NOT NULL,

    CONSTRAINT "ProjectGrant_pkey" PRIMARY KEY ("membershipId","projectId")
);

-- CreateTable
CREATE TABLE "Invitation" (
    "id" TEXT NOT NULL,
    "digest" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contact" TEXT NOT NULL,
    "persona" TEXT NOT NULL,
    "grants" JSONB NOT NULL,
    "invitedBy" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "claimedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "Invitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoginChallenge" (
    "digest" TEXT NOT NULL,
    "phone" TEXT,
    "ipHash" TEXT NOT NULL,
    "providerId" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),

    CONSTRAINT "LoginChallenge_pkey" PRIMARY KEY ("digest")
);

-- CreateTable
CREATE TABLE "ApprovalRequest" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "submittedBy" TEXT NOT NULL,
    "submitterName" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "StagingStatus" NOT NULL DEFAULT 'SUBMITTED',
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "comment" TEXT,

    CONSTRAINT "ApprovalRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LoginSession_expiresAt_idx" ON "LoginSession"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Invitation_digest_key" ON "Invitation"("digest");

-- CreateIndex
CREATE INDEX "Invitation_tenantId_contact_idx" ON "Invitation"("tenantId", "contact");

-- CreateIndex
CREATE INDEX "LoginChallenge_phone_createdAt_idx" ON "LoginChallenge"("phone", "createdAt");

-- CreateIndex
CREATE INDEX "LoginChallenge_ipHash_createdAt_idx" ON "LoginChallenge"("ipHash", "createdAt");

-- CreateIndex
CREATE INDEX "ApprovalRequest_projectId_status_createdAt_idx" ON "ApprovalRequest"("projectId", "status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "LedgerEntry_reversalOf_key" ON "LedgerEntry"("reversalOf");

-- CreateIndex
CREATE UNIQUE INDEX "User_googleSub_key" ON "User"("googleSub");

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- AddForeignKey
ALTER TABLE "LoginSession" ADD CONSTRAINT "LoginSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectGrant" ADD CONSTRAINT "ProjectGrant_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "TenantMembership"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectGrant" ADD CONSTRAINT "ProjectGrant_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalRequest" ADD CONSTRAINT "ApprovalRequest_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Legacy demo memberships are not verified users.
UPDATE "TenantMembership" SET "active" = false;
CREATE UNIQUE INDEX "one_original_owner" ON "TenantMembership"("tenantId") WHERE persona = 'ORIGINAL_OWNER' AND active;
CREATE UNIQUE INDEX "one_open_invitation" ON "Invitation"("tenantId", "contact") WHERE "claimedAt" IS NULL AND "revokedAt" IS NULL;
