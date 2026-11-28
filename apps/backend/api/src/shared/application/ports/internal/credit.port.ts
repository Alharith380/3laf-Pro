/**
 * Internal port: credit check consumed by `deals` when booking with CREDIT.
 * Owner: B2 · Sprint 1 (ticket 1.4).
 */
export interface CheckCreditInput {
  crusherId: string;
  amountCents: bigint;
}

export interface CheckCreditResult {
  allowed: boolean;
  code?: 'CREDIT_LIMIT_EXCEEDED' | 'CREDIT_ACCOUNT_FROZEN';
  remainingCents: bigint;
}

export interface CreditPort {
  checkCredit(input: CheckCreditInput): Promise<CheckCreditResult>;
}
