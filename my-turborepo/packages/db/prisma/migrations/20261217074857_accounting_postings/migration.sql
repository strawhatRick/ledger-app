-- CreateEnum
CREATE TYPE "AccountingEntryType" AS ENUM ('DEBIT', 'CREDIT');

-- CreateTable
CREATE TABLE "AccountingPosting" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "accountCode" TEXT NOT NULL,
    "entryType" "AccountingEntryType" NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "taxComponent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountingPosting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AccountingPosting_tenantId_projectId_accountCode_createdAt_idx" ON "AccountingPosting"("tenantId", "projectId", "accountCode", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AccountingPosting_tenantId_sourceType_sourceId_accountCode_key" ON "AccountingPosting"("tenantId", "sourceType", "sourceId", "accountCode");

-- AddForeignKey
ALTER TABLE "AccountingPosting" ADD CONSTRAINT "AccountingPosting_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountingPosting" ADD CONSTRAINT "AccountingPosting_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
