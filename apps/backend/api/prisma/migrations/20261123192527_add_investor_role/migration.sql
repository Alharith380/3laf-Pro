-- CreateEnum
CREATE TYPE "InvestorCapitalStatus" AS ENUM ('PENDING_RECEIPT', 'RECEIVED', 'POSTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "InvestorDealShareStatus" AS ENUM ('ACTIVE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "InvestorProfitRunStatus" AS ENUM ('DRAFT', 'APPROVED');

-- CreateEnum
CREATE TYPE "InvestorPayoutStatus" AS ENUM ('PENDING', 'PAID');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "LedgerAccount" ADD VALUE 'INVESTOR_CAPITAL';
ALTER TYPE "LedgerAccount" ADD VALUE 'INVESTOR_PROFIT_PAYABLE';
ALTER TYPE "LedgerAccount" ADD VALUE 'INVESTOR_PROFIT_EXPENSE';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'INVESTOR_APPROVED';
ALTER TYPE "NotificationType" ADD VALUE 'INVESTOR_CAPITAL_POSTED';
ALTER TYPE "NotificationType" ADD VALUE 'INVESTOR_PROFIT_DUE';
ALTER TYPE "NotificationType" ADD VALUE 'INVESTOR_PROFIT_PAID';

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'INVESTOR';

-- CreateTable
CREATE TABLE "InvestorProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "nationalId" TEXT NOT NULL,
    "iban" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "requestedAmountCents" BIGINT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InvestorProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvestorCapital" (
    "id" TEXT NOT NULL,
    "investorId" TEXT NOT NULL,
    "amountCents" BIGINT NOT NULL,
    "status" "InvestorCapitalStatus" NOT NULL DEFAULT 'PENDING_RECEIPT',
    "receivedById" TEXT,
    "receivedAt" TIMESTAMP(3),
    "postedById" TEXT,
    "postedAt" TIMESTAMP(3),
    "ledgerEntryId" TEXT,
    "receiptNote" TEXT,
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InvestorCapital_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvestorDealShare" (
    "id" TEXT NOT NULL,
    "dealId" TEXT NOT NULL,
    "investorId" TEXT NOT NULL,
    "capitalCents" BIGINT NOT NULL,
    "totalPoolCents" BIGINT NOT NULL,
    "shareBps" INTEGER NOT NULL,
    "profitBaseCents" BIGINT NOT NULL,
    "profitBps" INTEGER NOT NULL,
    "profitCents" BIGINT NOT NULL,
    "monthKey" TEXT NOT NULL,
    "status" "InvestorDealShareStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InvestorDealShare_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvestorProfitRun" (
    "id" TEXT NOT NULL,
    "monthKey" TEXT NOT NULL,
    "status" "InvestorProfitRunStatus" NOT NULL DEFAULT 'DRAFT',
    "totalCents" BIGINT NOT NULL,
    "createdById" TEXT NOT NULL,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InvestorProfitRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvestorProfitPayout" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "investorId" TEXT NOT NULL,
    "amountCents" BIGINT NOT NULL,
    "status" "InvestorPayoutStatus" NOT NULL DEFAULT 'PENDING',
    "shareIds" JSONB NOT NULL,
    "ledgerEntryId" TEXT,
    "settlementId" TEXT,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InvestorProfitPayout_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "InvestorProfile_userId_key" ON "InvestorProfile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "InvestorCapital_investorId_key" ON "InvestorCapital"("investorId");

-- CreateIndex
CREATE INDEX "InvestorCapital_status_idx" ON "InvestorCapital"("status");

-- CreateIndex
CREATE INDEX "InvestorDealShare_investorId_monthKey_idx" ON "InvestorDealShare"("investorId", "monthKey");

-- CreateIndex
CREATE INDEX "InvestorDealShare_monthKey_status_idx" ON "InvestorDealShare"("monthKey", "status");

-- CreateIndex
CREATE UNIQUE INDEX "InvestorDealShare_dealId_investorId_key" ON "InvestorDealShare"("dealId", "investorId");

-- CreateIndex
CREATE UNIQUE INDEX "InvestorProfitRun_monthKey_key" ON "InvestorProfitRun"("monthKey");

-- CreateIndex
CREATE INDEX "InvestorProfitRun_status_monthKey_idx" ON "InvestorProfitRun"("status", "monthKey");

-- CreateIndex
CREATE INDEX "InvestorProfitPayout_investorId_idx" ON "InvestorProfitPayout"("investorId");

-- CreateIndex
CREATE UNIQUE INDEX "InvestorProfitPayout_runId_investorId_key" ON "InvestorProfitPayout"("runId", "investorId");

-- AddForeignKey
ALTER TABLE "InvestorProfile" ADD CONSTRAINT "InvestorProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvestorCapital" ADD CONSTRAINT "InvestorCapital_investorId_fkey" FOREIGN KEY ("investorId") REFERENCES "InvestorProfile"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvestorProfitPayout" ADD CONSTRAINT "InvestorProfitPayout_runId_fkey" FOREIGN KEY ("runId") REFERENCES "InvestorProfitRun"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
