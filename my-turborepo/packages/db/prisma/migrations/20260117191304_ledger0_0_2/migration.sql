-- CreateTable
CREATE TABLE "PostingBatch" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PostingBatch_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_postingBatchId_fkey" FOREIGN KEY ("postingBatchId") REFERENCES "PostingBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
