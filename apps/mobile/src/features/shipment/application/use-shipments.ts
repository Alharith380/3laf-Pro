import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/shared/lib/http-client';
import { createIdempotencyKey } from '@/shared/lib/idempotency';
import { mutateOrQueue } from '@/shared/offline/mutate';
import type { CreateShipmentInput, Shipment } from '@/features/shipment/domain/types';

export function useShipments(status?: string) {
  return useQuery({ queryKey: ['shipments', status], queryFn: () => apiRequest<Shipment[]>(`/shipments${status ? `?status=${status}` : ''}`) });
}

export function useShipment(id?: string) {
  return useQuery({ queryKey: ['shipment', id], queryFn: () => apiRequest<Shipment>(`/shipments/${id}`), enabled: !!id });
}

export function useCreateShipment() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ idempotencyKey, ...input }: CreateShipmentInput & { idempotencyKey?: string }) => mutateOrQueue<Shipment>({ path: '/shipments', method: 'POST', body: input, idempotencyKey: idempotencyKey ?? createIdempotencyKey() }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['shipments'] }),
  });
}

export function useVerifyShipment() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: string | { id: string; idempotencyKey?: string }) => { const id = typeof input === 'string' ? input : input.id; const key = typeof input === 'string' ? createIdempotencyKey() : input.idempotencyKey ?? createIdempotencyKey(); return mutateOrQueue<Shipment>({ path: `/shipments/${id}/verify`, method: 'POST', body: {}, idempotencyKey: key }); },
    onSuccess: () => client.invalidateQueries({ queryKey: ['shipments'] }),
  });
}

export function useRelistRequest() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: string | { id: string; idempotencyKey?: string }) => { const id = typeof input === 'string' ? input : input.id; const key = typeof input === 'string' ? createIdempotencyKey() : input.idempotencyKey ?? createIdempotencyKey(); return mutateOrQueue<Shipment>({ path: `/shipments/${id}/relist-request`, method: 'POST', body: {}, idempotencyKey: key }); },
    onSuccess: () => client.invalidateQueries({ queryKey: ['shipments'] }),
  });
}

export function useWithdrawShipment() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: string | { id: string; idempotencyKey?: string }) => { const id = typeof input === 'string' ? input : input.id; const key = typeof input === 'string' ? createIdempotencyKey() : input.idempotencyKey ?? createIdempotencyKey(); return mutateOrQueue<Shipment>({ path: `/shipments/${id}/withdraw`, method: 'POST', body: {}, idempotencyKey: key }); },
    onSuccess: () => client.invalidateQueries({ queryKey: ['shipments'] }),
  });
}

export function useUpdateShipment() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, idempotencyKey, ...input }: { id: string; idempotencyKey?: string; [k: string]: unknown }) =>
      mutateOrQueue<Shipment>({ path: `/shipments/${id}`, method: 'PATCH', body: input, idempotencyKey: idempotencyKey ?? createIdempotencyKey() }),
    onSuccess: (_, vars) => { client.invalidateQueries({ queryKey: ['shipments'] }); client.invalidateQueries({ queryKey: ['shipment', vars.id] }); },
  });
}

export function useCancelShipment() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason, idempotencyKey }: { id: string; reason: string; idempotencyKey?: string }) =>
      mutateOrQueue<Shipment>({ path: `/shipments/${id}/cancel`, method: 'POST', body: { reason }, idempotencyKey: idempotencyKey ?? createIdempotencyKey() }),
    onSuccess: (_, vars) => { client.invalidateQueries({ queryKey: ['shipments'] }); client.invalidateQueries({ queryKey: ['shipment', vars.id] }); },
  });
}
