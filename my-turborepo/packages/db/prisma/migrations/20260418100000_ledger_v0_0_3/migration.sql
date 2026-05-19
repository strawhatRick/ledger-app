-- CreateEnum
CREATE TYPE "EntryType" AS ENUM ('EXPENSE', 'INCOME');

-- CreateEnum
CREATE TYPE "StagingStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "CostType" AS ENUM ('LABOR', 'MATERIAL', 'OTHER');

-- AlterTable
ALTER TABLE "StagingEntry" ADD COLUMN "vendorName" TEXT;

-- Backfill existing rows to preserve data consistency
UPDATE "StagingEntry"
SET "vendorName" = "partyId"
WHERE "vendorName" IS NULL;

-- AlterTable
ALTER TABLE "StagingEntry" ALTER COLUMN "vendorName" SET NOT NULL;
ALTER TABLE "StagingEntry" ADD COLUMN "costType" "CostType" NOT NULL DEFAULT 'OTHER';
ALTER TABLE "StagingEntry" ALTER COLUMN "entryType" TYPE "EntryType" USING ("entryType"::"EntryType");
ALTER TABLE "StagingEntry" ALTER COLUMN "status" TYPE "StagingStatus" USING ("status"::"StagingStatus");

-- AlterTable
ALTER TABLE "LedgerEntry" ADD COLUMN "vendorName" TEXT;

-- Backfill existing rows to preserve data consistency
UPDATE "LedgerEntry"
SET "vendorName" = "partyId"
WHERE "vendorName" IS NULL;

-- AlterTable
ALTER TABLE "LedgerEntry" ALTER COLUMN "vendorName" SET NOT NULL;
ALTER TABLE "LedgerEntry" ADD COLUMN "costType" "CostType" NOT NULL DEFAULT 'OTHER';
ALTER TABLE "LedgerEntry" ALTER COLUMN "entryType" TYPE "EntryType" USING ("entryType"::"EntryType");
