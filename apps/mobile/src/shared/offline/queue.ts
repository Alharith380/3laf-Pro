import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE } from '@/shared/config/constants';

export interface QueuedMutation {
  id: string;
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  path: string;
  body: Record<string, unknown>;
  idempotencyKey: string;
  createdAt: string;
  destructive: boolean;
}

export async function getQueue(): Promise<QueuedMutation[]> {
  const raw = await AsyncStorage.getItem(STORAGE.queueKey);
  if (!raw) return [];
  try { return JSON.parse(raw) as QueuedMutation[]; } catch { return []; }
}

export async function enqueueMutation(item: QueuedMutation): Promise<void> {
  const queue = await getQueue();
  if (queue.some((entry) => entry.idempotencyKey === item.idempotencyKey)) return;
  await AsyncStorage.setItem(STORAGE.queueKey, JSON.stringify([...queue, item]));
}

export async function removeQueuedMutation(id: string): Promise<void> {
  const queue = await getQueue();
  await AsyncStorage.setItem(STORAGE.queueKey, JSON.stringify(queue.filter((item) => item.id !== id)));
}

export async function clearQueue(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE.queueKey);
}
