import { useQuery } from '@tanstack/react-query';
import { apiRequest, API_BASE_URL } from '@/shared/lib/http-client';

export function getMediaUrl(id: string) {
  return `${API_BASE_URL}/media/${id}`;
}

export function useMedia(id?: string) {
  return useQuery({
    queryKey: ['media', id],
    queryFn: () => apiRequest<{ id: string; url?: string; contentType?: string }>(`/media/${id}`),
    enabled: !!id,
  });
}
