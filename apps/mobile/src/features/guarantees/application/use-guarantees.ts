import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/shared/lib/http-client';
import { createIdempotencyKey } from '@/shared/lib/idempotency';
import { mutateOrQueue } from '@/shared/offline/mutate';
import type { CollectResult, Guarantee } from '@/features/guarantees/domain/types';

export function useGuarantees() {
  return useQuery({ queryKey: ['guarantees'], queryFn: () => apiRequest<Guarantee[]>('/guarantees') });
}

export function useGuarantee(id?: string) {
  return useQuery({ queryKey: ['guarantee', id], queryFn: () => apiRequest<Guarantee>(`/guarantees/${id}`), enabled: !!id });
}

export function useSignGuarantee() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; password: string; idempotencyKey?: string }) => mutateOrQueue<Guarantee>({ path: `/guarantees/${input.id}/sign`, method: 'POST', body: { password: input.password }, idempotencyKey: input.idempotencyKey ?? createIdempotencyKey() }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['guarantees'] }),
  });
}

export function useCollectDebt() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ guaranteeId, idempotencyKey, ...input }: { guaranteeId: string; farmerId: string; amountCents: number; proofId: string; idempotencyKey?: string }) => mutateOrQueue<CollectResult>({ path: `/guarantees/${guaranteeId}/collect`, method: 'POST', body: input, idempotencyKey: idempotencyKey ?? createIdempotencyKey() }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['farmers'] }),
  });
}
