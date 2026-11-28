import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/shared/lib/http-client';
import { createIdempotencyKey } from '@/shared/lib/idempotency';
import { mutateOrQueue } from '@/shared/offline/mutate';
import type { Dispute, OpenDisputeInput } from '@/features/disputes/domain/types';

export function useDisputes(status?: string) {
  return useQuery({ queryKey: ['disputes', status], queryFn: () => apiRequest<Dispute[]>(`/disputes${status ? `?status=${status}` : ''}`) });
}

export function useDispute(id?: string) {
  return useQuery({ queryKey: ['dispute', id], queryFn: () => apiRequest<Dispute>(`/disputes/${id}`), enabled: !!id });
}

export function useOpenDispute() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ idempotencyKey, ...input }: OpenDisputeInput) => mutateOrQueue<Dispute>({ path: '/disputes', method: 'POST', body: { dealId: input.dealId, description: input.description, evidenceIds: input.evidenceIds }, idempotencyKey: idempotencyKey ?? createIdempotencyKey() }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['disputes'] }),
  });
}

export function useAddDisputeEvidence() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { disputeId: string; evidenceIds: string[]; idempotencyKey?: string }) => mutateOrQueue<Dispute>({ path: `/disputes/${input.disputeId}/evidence`, method: 'POST', body: { evidenceIds: input.evidenceIds }, idempotencyKey: input.idempotencyKey ?? createIdempotencyKey() }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['disputes'] }),
  });
}
