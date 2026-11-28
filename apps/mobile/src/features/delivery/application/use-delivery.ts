import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/shared/lib/http-client';
import { createIdempotencyKey } from '@/shared/lib/idempotency';
import { mutateOrQueue } from '@/shared/offline/mutate';
import type { Delivery, WeightPreview } from '@/features/delivery/domain/types';

export function useDeliveries(dealId?: string, status?: string) {
  const query = new URLSearchParams();
  if (dealId) query.set('dealId', dealId);
  if (status) query.set('status', status);
  return useQuery({ queryKey: ['deliveries', dealId, status], queryFn: () => apiRequest<Delivery[]>(`/delivery${query.size ? `?${query}` : ''}`) });
}

export function useDelivery(dealId?: string) {
  return useQuery({ queryKey: ['delivery', dealId], queryFn: () => apiRequest<Delivery>(`/delivery/${dealId}`), enabled: !!dealId });
}

export function useWeightPreview(dealId?: string, receivedWeightKg?: number) {
  return useQuery({
    queryKey: ['delivery-preview', dealId, receivedWeightKg],
    queryFn: () => apiRequest<WeightPreview>(`/delivery/${dealId}/preview?receivedWeightKg=${receivedWeightKg}`),
    enabled: !!dealId && !!receivedWeightKg && receivedWeightKg > 0,
  });
}

export function useReceiveDelivery() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ dealId, idempotencyKey, ...input }: { dealId: string; receivedWeightKg: number; notes?: string; idempotencyKey?: string }) => mutateOrQueue<Delivery>({ path: `/delivery/${dealId}/receive`, method: 'POST', body: { receivedWeightKg: input.receivedWeightKg, notes: input.notes }, idempotencyKey: idempotencyKey ?? createIdempotencyKey() }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['deliveries'] }),
  });
}

export function useConfirmDelivery() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: string | { dealId: string; idempotencyKey?: string }) => {
      const dealId = typeof input === 'string' ? input : input.dealId;
      const key = typeof input === 'string' ? createIdempotencyKey() : input.idempotencyKey ?? createIdempotencyKey();
      return apiRequest<Delivery>(`/delivery/${dealId}/confirm`, { method: 'POST', body: {}, idempotencyKey: key });
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ['deliveries'] }),
  });
}
