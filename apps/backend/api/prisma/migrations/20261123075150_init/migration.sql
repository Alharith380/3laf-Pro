-- CreateEnum
CREATE TYPE "Role" AS ENUM ('OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER', 'TRADER', 'CRUSHER', 'FARMER', 'MILK_COLLECTOR');

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('PENDING', 'ACTIVE', 'FROZEN', 'REJECTED');

-- CreateEnum
CREATE TYPE "MaterialStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "Grade" AS ENUM ('FIRST', 'SECOND', 'THIRD');

-- CreateEnum
CREATE TYPE "Cleanliness" AS ENUM ('NONE', 'CLEAN', 'ACCEPTABLE');

-- CreateEnum
CREATE TYPE "ShipmentStatus" AS ENUM ('REGISTERED', 'APPROVED', 'REJECTED', 'LISTED', 'BOOKED', 'LOADING', 'IN_TRANSIT', 'DELIVERED', 'CLOSED', 'CANCELLED', 'IN_DISPUTE', 'EXPIRED', 'RELIST_REQUESTED');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('NOT_CHECKED', 'PENDING', 'VERIFIED', 'MISMATCH', 'NOT_FOUND', 'UNAVAILABLE', 'OVERRIDE');

-- CreateEnum
CREATE TYPE "DealStatus" AS ENUM ('PENDING_APPROVAL', 'APPROVED', 'LOADING', 'IN_TRANSIT', 'DELIVERED', 'CLOSED', 'CANCELLED', 'IN_DISPUTE');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('UNPAID', 'PARTIALLY_PAID', 'PAID', 'OVERPAID', 'REFUNDED');

-- CreateEnum
CREATE TYPE "PaymentRecordStatus" AS ENUM ('PENDING', 'CONFIRMED', 'FAILED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'TRANSFER', 'WALLET');

-- CreateEnum
CREATE TYPE "DisputeStatus" AS ENUM ('OPEN', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "DisputeDecision" AS ENUM ('ACCEPT', 'DEDUCT', 'RETURN', 'REJECT');

-- CreateEnum
CREATE TYPE "GuaranteeStatus" AS ENUM ('DRAFT', 'ACTIVE', 'EXHAUSTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "DebtStatus" AS ENUM ('OPEN', 'PARTIALLY_PAID', 'COLLECTED', 'GUARANTEE_CALLED');

-- CreateEnum
CREATE TYPE "CreditStatus" AS ENUM ('OK', 'WARNING', 'FROZEN');

-- CreateEnum
CREATE TYPE "SettlementStatus" AS ENUM ('SCHEDULED', 'IN_REVIEW', 'DEFERRED', 'EXECUTED', 'FAILED');

-- CreateEnum
CREATE TYPE "ConsignmentStatus" AS ENUM ('RECEIVED', 'LISTED', 'SOLD', 'SETTLED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "LedgerAccount" AS ENUM ('CRUSHER_RECEIVABLE', 'FARMER_RECEIVABLE', 'TRADER_PAYABLE', 'COLLECTOR_PAYABLE', 'FARMER_BALANCE', 'BROKERAGE_FEE', 'CONSIGNMENT_FEE', 'COLLECTOR_FEE', 'CASH_BANK', 'SUSPENSE', 'DISPUTE_HOLD');

-- CreateEnum
CREATE TYPE "CommissionType" AS ENUM ('BROKERAGE', 'CONSIGNMENT', 'COLLECTOR');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('USER_APPROVED', 'USER_REJECTED', 'USER_FROZEN', 'PASSWORD_RESET', 'SHIPMENT_REVIEWED', 'SHIPMENT_LISTED', 'SHIPMENT_EXPIRED', 'SHIPMENT_RELISTED', 'VEHICLE_VERIFIED', 'VEHICLE_MISMATCH', 'VEHICLE_CHECK_FAILED', 'DEAL_BOOKED', 'DEAL_APPROVED', 'DEAL_CANCELLED', 'LOADING_RECORDED', 'ARRIVED', 'CONFIRMATION_DUE', 'AUTO_CONFIRMED', 'DISPUTE_OPENED', 'DISPUTE_DECIDED', 'DISPUTE_WINDOW_REOPENED', 'PAYMENT_RECORDED', 'PAYMENT_RESULT_CONFIRMED', 'PAYMENT_RESULT_FAILED', 'SETTLEMENT_DUE', 'SETTLEMENT_EXECUTED', 'SETTLEMENT_DEFERRED', 'CREDIT_FROZEN', 'GUARANTEE_SIGNED', 'DEBT_COLLECTED', 'FARMER_BALANCE_NEGATIVE');

-- CreateEnum
CREATE TYPE "FeedRequestStatus" AS ENUM ('PENDING', 'AGGREGATED', 'FULFILLED', 'CANCELLED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "status" "AccountStatus" NOT NULL DEFAULT 'PENDING',
    "companyName" TEXT,
    "rejectionReason" TEXT,
    "payoutAccount" TEXT,
    "payoutChangedAt" TIMESTAMP(3),
    "tokenVersion" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditEntry" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorRole" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "reason" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NameView" (
    "id" TEXT NOT NULL,
    "partyId" TEXT NOT NULL,
    "viewedBy" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NameView_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Policy" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "valueJson" JSONB NOT NULL,
    "validFrom" TIMESTAMP(3) NOT NULL,
    "validTo" TIMESTAMP(3),

    CONSTRAINT "Policy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OutboxEvent" (
    "id" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,

    CONSTRAINT "OutboxEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProcessedEvent" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "listenerName" TEXT NOT NULL,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProcessedEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdempotencyRecord" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "responseJson" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IdempotencyRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MediaAsset" (
    "id" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Material" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'TON',
    "status" "MaterialStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Material_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MaterialGrade" (
    "id" TEXT NOT NULL,
    "materialId" TEXT NOT NULL,
    "name" "Grade" NOT NULL,
    "cleanliness" "Cleanliness" NOT NULL DEFAULT 'NONE',

    CONSTRAINT "MaterialGrade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceRecord" (
    "id" TEXT NOT NULL,
    "materialId" TEXT NOT NULL,
    "gradeId" TEXT NOT NULL,
    "priceCents" BIGINT NOT NULL,
    "approvedBy" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validFrom" TIMESTAMP(3) NOT NULL,
    "validTo" TIMESTAMP(3),

    CONSTRAINT "PriceRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Shipment" (
    "id" TEXT NOT NULL,
    "traderId" TEXT NOT NULL,
    "materialId" TEXT NOT NULL,
    "gradeId" TEXT NOT NULL,
    "expectedWeightKg" BIGINT NOT NULL,
    "plateNumber" TEXT NOT NULL,
    "driverName" TEXT,
    "driverPhone" TEXT,
    "vehicleNumber" TEXT,
    "deliveryZone" TEXT,
    "deliveryAddress" TEXT,
    "status" "ShipmentStatus" NOT NULL DEFAULT 'REGISTERED',
    "verification" "VerificationStatus" NOT NULL DEFAULT 'NOT_CHECKED',
    "verificationMessage" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "overrideReason" TEXT,
    "listedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Shipment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Deal" (
    "id" TEXT NOT NULL,
    "shipmentId" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "status" "DealStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "paymentTerms" TEXT NOT NULL,
    "lockedPriceCents" BIGINT NOT NULL,
    "lockedWeightKg" BIGINT NOT NULL,
    "buyerLabel" TEXT,
    "traderLabel" TEXT,
    "cancelledReason" TEXT,
    "penaltyCents" BIGINT NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Deal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Delivery" (
    "id" TEXT NOT NULL,
    "dealId" TEXT NOT NULL,
    "loadedWeightKg" BIGINT,
    "receivedWeightKg" BIGINT,
    "leftAt" TIMESTAMP(3),
    "arrivedAt" TIMESTAMP(3),
    "confirmedAt" TIMESTAMP(3),
    "autoConfirmAt" TIMESTAMP(3),
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'APPROVED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Delivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CreditAccount" (
    "id" TEXT NOT NULL,
    "crusherId" TEXT NOT NULL,
    "limitCents" BIGINT NOT NULL DEFAULT 0,
    "usedCents" BIGINT NOT NULL DEFAULT 0,
    "exposureCents" BIGINT NOT NULL DEFAULT 0,
    "status" "CreditStatus" NOT NULL DEFAULT 'OK',
    "overdueSince" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreditAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Farmer" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "collectorId" TEXT,
    "balanceCents" BIGINT NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Farmer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Debt" (
    "id" TEXT NOT NULL,
    "farmerId" TEXT NOT NULL,
    "originRef" TEXT NOT NULL,
    "amountCents" BIGINT NOT NULL,
    "paidCents" BIGINT NOT NULL DEFAULT 0,
    "status" "DebtStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Debt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Guarantee" (
    "id" TEXT NOT NULL,
    "collectorId" TEXT NOT NULL,
    "capCents" BIGINT NOT NULL,
    "usedCents" BIGINT NOT NULL DEFAULT 0,
    "status" "GuaranteeStatus" NOT NULL DEFAULT 'DRAFT',
    "signedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Guarantee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedRequest" (
    "id" TEXT NOT NULL,
    "farmerId" TEXT NOT NULL,
    "materialId" TEXT NOT NULL,
    "gradeId" TEXT NOT NULL,
    "weightKg" BIGINT NOT NULL,
    "status" "FeedRequestStatus" NOT NULL DEFAULT 'PENDING',
    "shipmentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeedRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "code" "LedgerAccount" NOT NULL,
    "partyId" TEXT,
    "label" TEXT NOT NULL,
    "key" TEXT NOT NULL,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LedgerPeriod" (
    "id" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LedgerPeriod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LedgerEntry" (
    "id" TEXT NOT NULL,
    "receiptNumber" INTEGER NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "debit" "LedgerAccount" NOT NULL,
    "credit" "LedgerAccount" NOT NULL,
    "debitPartyId" TEXT,
    "creditPartyId" TEXT,
    "amountCents" BIGINT NOT NULL,
    "reference" TEXT NOT NULL,
    "note" TEXT,
    "createdBy" TEXT NOT NULL,
    "reversesEntryId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LedgerEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReceiptSequence" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "nextValue" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ReceiptSequence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommissionRate" (
    "id" TEXT NOT NULL,
    "brokerageBps" INTEGER NOT NULL,
    "consignmentBps" INTEGER NOT NULL,
    "collectorBps" INTEGER NOT NULL,
    "validFrom" TIMESTAMP(3) NOT NULL,
    "validTo" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CommissionRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Commission" (
    "id" TEXT NOT NULL,
    "type" "CommissionType" NOT NULL,
    "amountCents" BIGINT NOT NULL,
    "partyId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "ledgerEntry" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Commission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "partyId" TEXT NOT NULL,
    "amountCents" BIGINT NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "reference" TEXT NOT NULL,
    "attachmentId" TEXT,
    "exchangeRateToUsd" DECIMAL(65,30),
    "note" TEXT,
    "status" "PaymentStatus" NOT NULL DEFAULT 'UNPAID',
    "recordStatus" "PaymentRecordStatus" NOT NULL DEFAULT 'PENDING',
    "failureReason" TEXT,
    "suspense" BOOLEAN NOT NULL DEFAULT false,
    "confirmedAt" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentResult" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "status" "PaymentRecordStatus" NOT NULL,
    "resultRef" TEXT,
    "failureCode" TEXT,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Settlement" (
    "id" TEXT NOT NULL,
    "partyId" TEXT NOT NULL,
    "amountCents" BIGINT NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "status" "SettlementStatus" NOT NULL DEFAULT 'SCHEDULED',
    "deferredReason" TEXT,
    "deferredUntil" TIMESTAMP(3),
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "executedAt" TIMESTAMP(3),
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Settlement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Consignment" (
    "id" TEXT NOT NULL,
    "farmerId" TEXT NOT NULL,
    "materialId" TEXT NOT NULL,
    "gradeId" TEXT NOT NULL,
    "weightKg" BIGINT NOT NULL,
    "dropPointId" TEXT,
    "status" "ConsignmentStatus" NOT NULL DEFAULT 'RECEIVED',
    "priceCents" BIGINT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "listedAt" TIMESTAMP(3),
    "soldAt" TIMESTAMP(3),
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Consignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsignmentSale" (
    "id" TEXT NOT NULL,
    "consignmentId" TEXT NOT NULL,
    "dealId" TEXT NOT NULL,
    "amountCents" BIGINT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConsignmentSale_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- CreateIndex
CREATE INDEX "User_role_status_idx" ON "User"("role", "status");

-- CreateIndex
CREATE INDEX "AuditEntry_entityType_entityId_idx" ON "AuditEntry"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditEntry_actorId_idx" ON "AuditEntry"("actorId");

-- CreateIndex
CREATE INDEX "AuditEntry_at_idx" ON "AuditEntry"("at");

-- CreateIndex
CREATE INDEX "NameView_partyId_idx" ON "NameView"("partyId");

-- CreateIndex
CREATE INDEX "Notification_userId_isRead_idx" ON "Notification"("userId", "isRead");

-- CreateIndex
CREATE INDEX "Policy_key_validFrom_idx" ON "Policy"("key", "validFrom");

-- CreateIndex
CREATE INDEX "OutboxEvent_publishedAt_occurredAt_idx" ON "OutboxEvent"("publishedAt", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "ProcessedEvent_eventId_listenerName_key" ON "ProcessedEvent"("eventId", "listenerName");

-- CreateIndex
CREATE UNIQUE INDEX "IdempotencyRecord_key_key" ON "IdempotencyRecord"("key");

-- CreateIndex
CREATE UNIQUE INDEX "MaterialGrade_materialId_name_key" ON "MaterialGrade"("materialId", "name");

-- CreateIndex
CREATE INDEX "PriceRecord_materialId_gradeId_validFrom_idx" ON "PriceRecord"("materialId", "gradeId", "validFrom");

-- CreateIndex
CREATE INDEX "Shipment_status_materialId_gradeId_idx" ON "Shipment"("status", "materialId", "gradeId");

-- CreateIndex
CREATE UNIQUE INDEX "Deal_shipmentId_key" ON "Deal"("shipmentId");

-- CreateIndex
CREATE INDEX "Deal_status_idx" ON "Deal"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Delivery_dealId_key" ON "Delivery"("dealId");

-- CreateIndex
CREATE UNIQUE INDEX "CreditAccount_crusherId_key" ON "CreditAccount"("crusherId");

-- CreateIndex
CREATE UNIQUE INDEX "Farmer_userId_key" ON "Farmer"("userId");

-- CreateIndex
CREATE INDEX "Debt_farmerId_status_idx" ON "Debt"("farmerId", "status");

-- CreateIndex
CREATE INDEX "Guarantee_collectorId_status_idx" ON "Guarantee"("collectorId", "status");

-- CreateIndex
CREATE INDEX "FeedRequest_status_idx" ON "FeedRequest"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Account_key_key" ON "Account"("key");

-- CreateIndex
CREATE INDEX "Account_code_idx" ON "Account"("code");

-- CreateIndex
CREATE UNIQUE INDEX "LedgerEntry_receiptNumber_key" ON "LedgerEntry"("receiptNumber");

-- CreateIndex
CREATE INDEX "LedgerEntry_reference_idx" ON "LedgerEntry"("reference");

-- CreateIndex
CREATE INDEX "LedgerEntry_debit_idx" ON "LedgerEntry"("debit");

-- CreateIndex
CREATE INDEX "LedgerEntry_credit_idx" ON "LedgerEntry"("credit");

-- CreateIndex
CREATE INDEX "LedgerEntry_occurredAt_idx" ON "LedgerEntry"("occurredAt");

-- CreateIndex
CREATE INDEX "CommissionRate_validFrom_idx" ON "CommissionRate"("validFrom");

-- CreateIndex
CREATE INDEX "Commission_type_idx" ON "Commission"("type");

-- CreateIndex
CREATE INDEX "Commission_reference_idx" ON "Commission"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_reference_key" ON "Payment"("reference");

-- CreateIndex
CREATE INDEX "Payment_partyId_status_idx" ON "Payment"("partyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentResult_paymentId_key" ON "PaymentResult"("paymentId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentResult_reference_key" ON "PaymentResult"("reference");

-- CreateIndex
CREATE INDEX "Settlement_status_dueDate_idx" ON "Settlement"("status", "dueDate");

-- CreateIndex
CREATE INDEX "Consignment_status_idx" ON "Consignment"("status");

-- CreateIndex
CREATE UNIQUE INDEX "ConsignmentSale_consignmentId_dealId_key" ON "ConsignmentSale"("consignmentId", "dealId");

-- AddForeignKey
ALTER TABLE "MaterialGrade" ADD CONSTRAINT "MaterialGrade_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Debt" ADD CONSTRAINT "Debt_farmerId_fkey" FOREIGN KEY ("farmerId") REFERENCES "Farmer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedRequest" ADD CONSTRAINT "FeedRequest_farmerId_fkey" FOREIGN KEY ("farmerId") REFERENCES "Farmer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentResult" ADD CONSTRAINT "PaymentResult_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Consignment" ADD CONSTRAINT "Consignment_farmerId_fkey" FOREIGN KEY ("farmerId") REFERENCES "Farmer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
