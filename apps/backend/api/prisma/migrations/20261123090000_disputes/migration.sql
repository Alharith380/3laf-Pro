-- CreateTable
CREATE TABLE "Dispute" (
    "id" TEXT NOT NULL,
    "dealId" TEXT NOT NULL,
    "shipmentId" TEXT,
    "openedBy" TEXT NOT NULL,
    "status" "DisputeStatus" NOT NULL DEFAULT 'OPEN',
    "decision" "DisputeDecision",
    "description" TEXT NOT NULL,
    "evidenceIds" JSONB NOT NULL,
    "deductedCents" BIGINT NOT NULL DEFAULT 0,
    "heldCents" BIGINT NOT NULL DEFAULT 0,
    "holdEntryId" TEXT,
    "correctionEntryId" TEXT,
    "windowClosesAt" TIMESTAMP(3) NOT NULL,
    "windowReopenedAt" TIMESTAMP(3),
    "reviewedBy" TEXT,
    "reviewNote" TEXT,
    "resolutionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "Dispute_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Dispute_status_dealId_idx" ON "Dispute"("status", "dealId");
CREATE INDEX "Dispute_windowClosesAt_idx" ON "Dispute"("windowClosesAt");
