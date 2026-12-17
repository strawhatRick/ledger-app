-- CreateEnum
CREATE TYPE "CustomerPaymentType" AS ENUM ('MILESTONE', 'GST_SETTLEMENT');

-- AlterTable
ALTER TABLE "CustomerPayment" ADD COLUMN "paymentType" "CustomerPaymentType" NOT NULL DEFAULT 'MILESTONE';

-- CreateTable
CREATE TABLE "CustomerGstSettlementAllocation" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "CustomerGstSettlementAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CustomerGstSettlementAllocation_paymentId_invoiceId_key" ON "CustomerGstSettlementAllocation"("paymentId", "invoiceId");

-- CreateIndex
CREATE INDEX "CustomerGstSettlementAllocation_invoiceId_idx" ON "CustomerGstSettlementAllocation"("invoiceId");

-- AddForeignKey
ALTER TABLE "CustomerGstSettlementAllocation" ADD CONSTRAINT "CustomerGstSettlementAllocation_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "CustomerPayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerGstSettlementAllocation" ADD CONSTRAINT "CustomerGstSettlementAllocation_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "CustomerInvoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
