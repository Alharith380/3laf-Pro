import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/shared/lib/http-client';

export interface LedgerStatementLine {
  id: string;
  receiptNumber?: number;
  date?: string;
  occurredAt?: string;
  debit?: string;
  credit?: string;
  amountCents?: number | string;
  reference?: string;
  note?: string | null;
  runningCents?: number | string;
}

export interface LedgerStatement {
  partyId: string;
  from?: string | null;
  to?: string | null;
  lines: LedgerStatementLine[];
  closingBalanceCents: number | string;
}

export function useLedgerStatement(partyId?: string) {
  return useQuery({
    queryKey: ['ledger-statement', partyId],
    queryFn: () => apiRequest<LedgerStatement>(`/ledger/statement${partyId ? `?partyId=${encodeURIComponent(partyId)}` : ''}`),
    enabled: !!partyId,
  });
}
