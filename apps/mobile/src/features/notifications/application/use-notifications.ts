import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/shared/lib/http-client';
import { showLocalNotification } from '@/shared/notifications/local';

export interface AppNotification { id: string; type: string; title: string; message: string; isRead: boolean; createdAt: string; }

const notified = new Set<string>();
export function useNotifications(unread?: boolean) {
  const query = useQuery({ queryKey: ['notifications', unread], queryFn: () => apiRequest<AppNotification[]>(`/notifications${unread ? '?unread=true' : ''}`) });
  useEffect(() => {
    query.data?.filter((item) => !item.isRead && !notified.has(item.id)).forEach((item) => {
      notified.add(item.id);
      showLocalNotification(item.title, item.message).catch(() => undefined);
    });
  }, [query.data]);
  return query;
}

export function useReadNotification() {
  const client = useQueryClient();
  return useMutation({ mutationFn: (id: string) => apiRequest<AppNotification>(`/notifications/${id}/read`, { method: 'PATCH' }), onSuccess: () => client.invalidateQueries({ queryKey: ['notifications'] }) });
}

export function useReadAllNotifications() {
  const client = useQueryClient();
  return useMutation({ mutationFn: () => apiRequest<{ message: string }>('/notifications/read-all', { method: 'PATCH' }), onSuccess: () => client.invalidateQueries({ queryKey: ['notifications'] }) });
}
