export interface Dispute { id: string; dealId: string; status: string; description: string; evidenceIds?: string[]; amountHeldCents?: number; decision?: string; decisionNote?: string; windowClosesAt?: string; windowReopenedAt?: string; createdAt?: string; }
export interface OpenDisputeInput { dealId: string; description: string; evidenceIds: string[]; idempotencyKey?: string; }
