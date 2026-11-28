-- Farmer purchase payments: Stripe card checkout, invoices, credit terms.

-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'CARD';
ALTER TYPE "NotificationType" ADD VALUE 'INVOICE_ISSUED';

-- AlterEnum
CREATE TYPE "CheckoutSessionStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED', 'EXPIRED');
CREATE TYPE "InvoiceStatus" AS ENUM ('ISSUED', 'PAID', 'VOID');

-- AlterTable
ALTER TABLE "Debt"
  ADD COLUMN "termDays" INTEGER NOT NULL DEFAULT 30,
  ADD COLUMN "dueAt" TIMESTAMP(3),
  ADD COLUMN "contractRef" TEXT,
  ADD COLUMN "contractSnapshot" JSONB;

CREATE INDEX "Debt_dueAt_idx" ON "Debt"("dueAt");

-- CreateTable
CREATE TABLE "CheckoutSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "shipmentId" TEXT NOT NULL,
    "amountCents" BIGINT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'usd',
    "status" "CheckoutSessionStatus" NOT NULL DEFAULT 'PENDING',
    "idempotencyKey" TEXT NOT NULL,
    "stripeSessionId" TEXT,
    "paymentIntentId" TEXT,
    "dealId" TEXT,
    "paymentId" TEXT,
    "invoiceId" TEXT,
    "failureReason" TEXT,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CheckoutSession_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CheckoutSession_idempotencyKey_key" ON "CheckoutSession"("idempotencyKey");
CREATE UNIQUE INDEX "CheckoutSession_stripeSessionId_key" ON "CheckoutSession"("stripeSessionId");
CREATE INDEX "CheckoutSession_userId_status_idx" ON "CheckoutSession"("userId", "status");
CREATE INDEX "CheckoutSession_shipmentId_idx" ON "CheckoutSession"("shipmentId");

-- CreateTable
CREATE TABLE "Invoice" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "dealId" TEXT NOT NULL,
    "partyId" TEXT NOT NULL,
    "amountCents" BIGINT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "status" "InvoiceStatus" NOT NULL DEFAULT 'ISSUED',
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paidAt" TIMESTAMP(3),
    "paymentId" TEXT,
    "lineItems" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Invoice_number_key" ON "Invoice"("number");
CREATE UNIQUE INDEX "Invoice_dealId_key" ON "Invoice"("dealId");
CREATE INDEX "Invoice_partyId_issuedAt_idx" ON "Invoice"("partyId", "issuedAt");

-- CreateTable
CREATE TABLE "InvoiceSequence" (
    "id" TEXT NOT NULL,
    "nextValue" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "InvoiceSequence_pkey" PRIMARY KEY ("id")
);

INSERT INTO "InvoiceSequence" ("id", "nextValue") VALUES ('singleton', 1);
