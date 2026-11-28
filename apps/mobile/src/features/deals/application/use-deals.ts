import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/shared/lib/http-client';
import { createIdempotencyKey } from '@/shared/lib/idempotency';
import { mutateOrQueue } from '@/shared/offline/mutate';
import type { BookDealData, Deal, MarketShipment } from '@/features/deals/domain/types';

export function useMarket(filters?: { materialId?: string; gradeId?: string; minWeightKg?: number; maxWeightKg?: number }) {
  const query = new URLSearchParams();
  Object.entries(filters ?? {}).forEach(([key, value]) => { if (value !== undefined && value !== '') query.set(key, String(value)); });
  return useQuery({ queryKey: ['market', filters], queryFn: () => apiRequest<MarketShipment[]>(`/market${query.size ? `?${query}` : ''}`) });
}

export function useMarketShipment(id?: string) {
  return useQuery({ queryKey: ['market', id], queryFn: () => apiRequest<MarketShipment>(`/market/${id}`), enabled: !!id });
}

export function useBookDeal() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ idempotencyKey, ...input }: { shipmentId: string; paymentTerms: 'CASH' | 'CREDIT'; idempotencyKey?: string }) => mutateOrQueue<BookDealData>({ path: '/deals/book', method: 'POST', body: input, idempotencyKey: idempotencyKey ?? createIdempotencyKey() }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['deals'] }); client.invalidateQueries({ queryKey: ['market'] }); },
  });
}

export function useDeals() {
  return useQuery({ queryKey: ['deals'], queryFn: () => apiRequest<Deal[]>('/deals') });
}

export function useDeal(id?: string) {
  return useQuery({ queryKey: ['deal', id], queryFn: () => apiRequest<Deal>(`/deals/${id}`), enabled: !!id });
}
