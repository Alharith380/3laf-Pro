import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/shared/lib/http-client';

export interface Material { id: string; name: string; unit: 'TON' | 'KG'; status: 'ACTIVE' | 'INACTIVE'; grades?: Grade[]; }
export interface Grade { id: string; name: 'FIRST' | 'SECOND' | 'THIRD'; cleanliness?: 'NONE' | 'CLEAN' | 'ACCEPTABLE'; }

export function useMaterials() {
  return useQuery({ queryKey: ['materials'], queryFn: () => apiRequest<Material[]>('/materials?status=ACTIVE') });
}

export function usePrices(materialId?: string, gradeId?: string) {
  const query = new URLSearchParams();
  if (materialId) query.set('materialId', materialId);
  if (gradeId) query.set('gradeId', gradeId);
  return useQuery({ queryKey: ['prices', materialId, gradeId], queryFn: () => apiRequest<Price[]>(`/prices${query.size ? `?${query}` : ''}`) });
}

export interface Price { materialId: string; materialName: string; grade: string; priceCents: number; currency: string; unit: string; approvedBy: string; approvedAt: string; validFrom: string; validTo?: string | null; }
