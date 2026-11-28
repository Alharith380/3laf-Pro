/** Investor portal shapes mirror contracts/openapi.yaml and the live backend responses. */

export type InvestorCapitalStatus = 'PENDING_RECEIPT' | 'RECEIVED' | 'POSTED' | 'REJECTED';
export type DealShareStatus = 'ACTIVE' | 'CANCELLED';
export type PayoutStatus = 'PENDING' | 'PAID';
export type ProfitRunStatus = 'DRAFT' | 'APPROVED';

/** GET /investors/me — identity + capital + lifetime profit summary. */
export interface InvestorProfile {
  id: string;
  userId: string;
  fullName: string;
  phone?: string;
  accountStatus: string;
  nationalId: string;
  iban: string;
  address: string;
  requestedAmountCents: number;
  capitalAmountCents: number;
  capitalStatus: InvestorCapitalStatus;
  receivedAt?: string | null;
  postedAt?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
  investedDealsCount: number;
  totalPoolCents: number;
  paidProfitCents: number;
  pendingProfitCents: number;
}

/** GET /investors/me/deals — a snapshot share of a funded deal. */
export interface InvestorDealShare {
  id: string;
  dealId: string;
  dealStatus: string;
  shipmentId?: string | null;
  materialId?: string | null;
  plateNumber?: string | null;
  monthKey: string;
  status: DealShareStatus;
  capitalCents: number;
  totalPoolCents: number;
  shareBps: number;
  profitBaseCents: number;
  profitBps: number;
  profitCents: number;
  createdAt: string;
}

/** GET /investors/me/profits — one monthly payout. */
export interface InvestorProfitPayout {
  id: string;
  monthKey: string;
  amountCents: number;
  status: PayoutStatus;
  runStatus: ProfitRunStatus;
  paidAt?: string | null;
}
