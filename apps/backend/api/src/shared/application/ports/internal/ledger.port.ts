/**
 * Internal port: append-only ledger posting.
 * Owner: B2 · Sprint 1 (ticket 1.4) — signature; real implementation
 * lands with the ledger feature in Sprint 4.
 */
export type LedgerAccountName =
  | 'CRUSHER_RECEIVABLE'
  | 'FARMER_RECEIVABLE'
  | 'TRADER_PAYABLE'
  | 'COLLECTOR_PAYABLE'
  | 'FARMER_BALANCE'
  | 'BROKERAGE_FEE'
  | 'CONSIGNMENT_FEE'
  | 'COLLECTOR_FEE'
  | 'CASH_BANK'
  | 'SUSPENSE'
  | 'DISPUTE_HOLD'
  | 'INVESTOR_CAPITAL'
  | 'INVESTOR_PROFIT_PAYABLE'
  | 'INVESTOR_PROFIT_EXPENSE';

export interface PostEntryInput {
  reference: string;
  debit: LedgerAccountName;
  credit: LedgerAccountName;
  amountCents: bigint;
  createdBy: string;
  idempotencyKey: string;
  note?: string;
  debitPartyId?: string;
  creditPartyId?: string;
}

export interface PostEntryResult {
  entryId: string;
  receiptNumber: number;
}

export interface LedgerPort {
  postEntry(tx: unknown, input: PostEntryInput): Promise<PostEntryResult>;
}
