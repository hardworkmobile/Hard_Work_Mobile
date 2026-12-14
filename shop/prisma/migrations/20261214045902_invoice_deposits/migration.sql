-- CreateEnum
CREATE TYPE "InvoiceKind" AS ENUM ('DEPOSIT', 'FINAL');

-- DropIndex
DROP INDEX "Invoice_workOrderId_key";

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "credit" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "kind" "InvoiceKind" NOT NULL DEFAULT 'FINAL';

-- CreateIndex
CREATE INDEX "Invoice_workOrderId_idx" ON "Invoice"("workOrderId");
