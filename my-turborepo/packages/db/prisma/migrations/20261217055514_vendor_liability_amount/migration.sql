/*
  Warnings:

  - Added the required column `liabilityAmount` to the `VendorConsignment` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "VendorConsignment" ADD COLUMN     "liabilityAmount" DECIMAL(18,2) NOT NULL;
