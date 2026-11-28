import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/shared/lib/http-client';
import { createIdempotencyKey } from '@/shared/lib/idempotency';
import { mutateOrQueue } from '@/shared/offline/mutate';
import type { Consignment, Farmer, FarmerAccount, FeedRequest } from '@/features/farmer/domain/types';

export function useFarmers() {
  return useQuery({ queryKey: ['farmers'], queryFn: () => apiRequest<Farmer[]>('/farmers') });
}

export function useFarmerAccount(farmerId?: string) {
  return useQuery({ queryKey: ['farmer-account', farmerId], queryFn: () => apiRequest<FarmerAccount>(`/farmers/${farmerId}/account`), enabled: !!farmerId });
}

/** FARMER has no farmer id in the token; the backend resolves the record from /auth/me. */
export function useMyFarmerAccount() {
  return useQuery({ queryKey: ['farmer-account', 'me'], queryFn: () => apiRequest<FarmerAccount>('/farmers/me/account') });
}

export function useCreateFeedRequest() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ idempotencyKey, ...input }: { materialId: string; gradeId: string; weightKg: number; idempotencyKey?: string }) => mutateOrQueue<FeedRequest>({ path: '/farmers/feed-requests', method: 'POST', body: input, idempotencyKey: idempotencyKey ?? createIdempotencyKey() }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['farmer-account'] }),
  });
}

export function useConsignments() {
  return useQuery({ queryKey: ['consignments'], queryFn: () => apiRequest<Consignment[]>('/consignments') });
}

export function useCreateConsignment() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ idempotencyKey, ...input }: { materialId: string; gradeId: string; weightKg: number; dropPointId: string; idempotencyKey?: string }) => mutateOrQueue<Consignment>({ path: '/consignments', method: 'POST', body: input, idempotencyKey: idempotencyKey ?? createIdempotencyKey() }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['consignments'] }),
  });
}
