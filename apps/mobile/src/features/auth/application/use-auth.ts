import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/shared/lib/http-client';
import { createIdempotencyKey } from '@/shared/lib/idempotency';
import { mutateOrQueue } from '@/shared/offline/mutate';
import { useAuthStore } from '@/features/auth/application/auth-store';
import type { LoginData, RegisterData, ResubmitData, User } from '@/features/auth/domain/types';

export type RegisterInput = {
  fullName: string;
  phone: string;
  password: string;
  role: 'TRADER' | 'CRUSHER' | 'FARMER' | 'MILK_COLLECTOR' | 'INVESTOR';
  companyName?: string;
  // INVESTOR only — the backend stores these in InvestorProfile.
  nationalId?: string;
  iban?: string;
  address?: string;
  requestedAmountCents?: number;
};

export function useLogin() {
  const setSession = useAuthStore((state) => state.setSession);
  return useMutation({
    mutationFn: (input: { phone: string; password: string }) => apiRequest<LoginData>('/auth/login', { method: 'POST', auth: false, body: input }),
    onSuccess: (data) => setSession(data.token, data.user),
  });
}

export function useRegister() {
  return useMutation({
    mutationFn: (input: RegisterInput) => {
      const { role } = input;
      // Keep field payloads exactly as before; the backend rejects unknown
      // personal fields only for non-investors by ignoring them, but sending
      // the right shape keeps the contract explicit.
      const body: Record<string, unknown> = role === 'INVESTOR'
        ? {
            fullName: input.fullName,
            phone: input.phone,
            password: input.password,
            role,
            nationalId: input.nationalId,
            iban: input.iban,
            address: input.address,
            requestedAmountCents: input.requestedAmountCents,
          }
        : {
            fullName: input.fullName,
            phone: input.phone,
            password: input.password,
            role,
            ...(input.companyName ? { companyName: input.companyName } : {}),
          };
      return apiRequest<RegisterData>('/auth/register', { method: 'POST', auth: false, body });
    },
  });
}

export function useResubmit() {
  const setUser = useAuthStore((state) => state.setUser);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { fullName: string; phone: string; companyName?: string }) => mutateOrQueue<ResubmitData>({ path: '/auth/resubmit', method: 'POST', body: input, idempotencyKey: createIdempotencyKey() }),
    onSuccess: async () => {
      const current = useAuthStore.getState().user;
      if (current) setUser({ ...current, status: 'PENDING' });
      await queryClient.invalidateQueries({ queryKey: ['me'] });
    },
  });
}

export function useMe(enabled = true) {
  return useQuery({
    queryKey: ['me'],
    queryFn: () => apiRequest<User>('/auth/me'),
    enabled,
  });
}

/** PATCH /auth/me returns only the updated fields — merge, never replace. */
export type UpdateMeData = Pick<User, 'id' | 'fullName' | 'companyName'>;

export function useUpdateMe() {
  const queryClient = useQueryClient();
  const setUser = useAuthStore((state) => state.setUser);
  return useMutation({
    mutationFn: (input: { fullName?: string; phone?: string; companyName?: string }) => apiRequest<UpdateMeData>('/auth/me', { method: 'PATCH', body: input }),
    onSuccess: async (updated) => {
      const current = useAuthStore.getState().user;
      if (current) setUser({ ...current, ...updated });
      await queryClient.invalidateQueries({ queryKey: ['me'] });
    },
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (input: { currentPassword: string; newPassword: string }) => apiRequest<{ message: string }>('/auth/change-password', { method: 'POST', body: input }),
  });
}

export function useRecheckPassword() {
  return useMutation({
    mutationFn: (password: string) => apiRequest<{ verified: boolean; verifiedAt: string }>('/auth/recheck-password', { method: 'POST', body: { password } }),
  });
}
