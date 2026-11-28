/**
 * Internal port: guarantee verification consumed by `deals` at booking.
 * Owner: B2 · Sprint 1 (ticket 1.4) — signature; real implementation
 * lands with guarantees in Sprint 3.
 */
export interface VerifyGuaranteeInput {
  farmerId: string;
  amountCents: bigint;
}

export interface VerifyGuaranteeResult {
  ok: boolean;
  code?: 'NO_ACTIVE_GUARANTEE' | 'GUARANTEE_CAP_EXCEEDED';
  guaranteeId?: string;
  remainingCents?: bigint;
}

export interface GuaranteePort {
  verifyGuarantee(input: VerifyGuaranteeInput): Promise<VerifyGuaranteeResult>;
}
