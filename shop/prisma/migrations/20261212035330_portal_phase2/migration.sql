-- AlterTable
ALTER TABLE "WorkOrder" ADD COLUMN     "estimateApprovedAt" TIMESTAMP(3),
ADD COLUMN     "estimateApprovedIp" TEXT,
ADD COLUMN     "estimateApprovedName" TEXT,
ADD COLUMN     "estimateDeclineReason" TEXT,
ADD COLUMN     "estimateDeclinedAt" TIMESTAMP(3),
ADD COLUMN     "estimateItems" JSONB,
ADD COLUMN     "estimateSentAt" TIMESTAMP(3),
ADD COLUMN     "estimateSubtotal" DOUBLE PRECISION,
ADD COLUMN     "estimateTax" DOUBLE PRECISION,
ADD COLUMN     "estimateTotal" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "JobPart" (
    "id" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "partNumber" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "notes" TEXT,
    "link" TEXT,
    "haveIt" BOOLEAN NOT NULL DEFAULT false,
    "haveItAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JobPart_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobMessage" (
    "id" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "fromCustomer" BOOLEAN NOT NULL,
    "body" TEXT NOT NULL,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "JobPart_workOrderId_idx" ON "JobPart"("workOrderId");

-- CreateIndex
CREATE INDEX "JobMessage_workOrderId_createdAt_idx" ON "JobMessage"("workOrderId", "createdAt");

-- AddForeignKey
ALTER TABLE "JobPart" ADD CONSTRAINT "JobPart_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobMessage" ADD CONSTRAINT "JobMessage_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
