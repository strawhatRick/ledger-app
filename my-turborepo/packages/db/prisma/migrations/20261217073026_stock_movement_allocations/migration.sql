/*
  Warnings:

  - Added the required column `totalCost` to the `StockMovement` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "StockMovement" ADD COLUMN     "totalCost" DECIMAL(18,2) NOT NULL;

-- CreateTable
CREATE TABLE "StockMovementAllocation" (
    "id" TEXT NOT NULL,
    "movementId" TEXT NOT NULL,
    "layerId" TEXT NOT NULL,
    "quantity" DECIMAL(18,3) NOT NULL,
    "unitCost" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "StockMovementAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StockMovementAllocation_layerId_idx" ON "StockMovementAllocation"("layerId");

-- CreateIndex
CREATE UNIQUE INDEX "StockMovementAllocation_movementId_layerId_key" ON "StockMovementAllocation"("movementId", "layerId");

-- AddForeignKey
ALTER TABLE "StockMovementAllocation" ADD CONSTRAINT "StockMovementAllocation_movementId_fkey" FOREIGN KEY ("movementId") REFERENCES "StockMovement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovementAllocation" ADD CONSTRAINT "StockMovementAllocation_layerId_fkey" FOREIGN KEY ("layerId") REFERENCES "StockReceiptLayer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
