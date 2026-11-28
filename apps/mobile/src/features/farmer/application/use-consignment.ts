import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/shared/lib/http-client';
import type { Consignment } from '@/features/farmer/domain/types';

export function useConsignment(id?: string) {
  return useQuery({ queryKey: ['consignment', id], queryFn: () => apiRequest<Consignment>(`/consignments/${id}`), enabled: !!id });
}
