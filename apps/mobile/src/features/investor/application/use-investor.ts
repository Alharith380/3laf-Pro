import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/shared/lib/http-client';
import type { InvestorDealShare, InvestorProfitPayout, InvestorProfile } from '@/features/investor/domain/types';

/** The backend resolves the investor from the bearer token — no id is sent. */
export function useInvestorProfile() {
  return useQuery({
    queryKey: ['investor', 'me'],
    queryFn: () => apiRequest<InvestorProfile>('/investors/me'),
  });
}

export function useInvestorDeals(from?: string, to?: string) {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const suffix = params.toString();
  return useQuery({
    queryKey: ['investor', 'deals', from, to],
    queryFn: () => apiRequest<InvestorDealShare[]>(`/investors/me/deals${suffix ? `?${suffix}` : ''}`),
  });
}

/** Monthly profit payouts with their parent run status. */
export function useInvestorProfits() {
  return useQuery({
    queryKey: ['investor', 'profits'],
    queryFn: () => apiRequest<InvestorProfitPayout[]>('/investors/me/profits'),
  });
}
