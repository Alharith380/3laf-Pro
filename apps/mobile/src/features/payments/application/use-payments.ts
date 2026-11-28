import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/shared/lib/http-client';
import { createIdempotencyKey } from '@/shared/lib/idempotency';
import { mutateOrQueue } from '@/shared/offline/mutate';
import type { CheckoutSession, Invoice, Payment } from '@/features/payments/domain/types';

export function usePayments() {
  return useQuery({ queryKey: ['payments'], queryFn: () => apiRequest<Payment[]>('/payments') });
}

export function usePayment(id?: string) {
  return useQuery({ queryKey: ['payment', id], queryFn: () => apiRequest<Payment>(`/payments/${id}`), enabled: !!id });
}

export function useCreateCheckout() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { shipmentId: string; idempotencyKey?: string }) =>
      mutateOrQueue<CheckoutSession>({
        path: '/payments/checkout',
        method: 'POST',
        body: { shipmentId: input.shipmentId },
        idempotencyKey: input.idempotencyKey ?? createIdempotencyKey(),
      }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['payments'] });
      client.invalidateQueries({ queryKey: ['invoices'] });
      client.invalidateQueries({ queryKey: ['deals'] });
    },
  });
}

export function useCheckoutSession(id?: string) {
  return useQuery({
    queryKey: ['checkout-session', id],
    queryFn: () => apiRequest<CheckoutSession>(`/payments/checkout/${id}`),
    enabled: !!id,
    refetchInterval: (q) => (q.state.data?.status === 'PENDING' ? 4000 : false),
  });
}

export function useInvoices() {
  return useQuery({ queryKey: ['invoices'], queryFn: () => apiRequest<Invoice[]>('/invoices') });
}

export function useInvoice(id?: string) {
  return useQuery({ queryKey: ['invoice', id], queryFn: () => apiRequest<Invoice>(`/invoices/${id}`), enabled: !!id });
}
